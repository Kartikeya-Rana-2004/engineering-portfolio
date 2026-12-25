"""Run the real AWSFlow worker against local stand-ins for S3 and SQS, and kill it anywhere.

The queue follows the rules that matter here: a message is hidden while it is worked on,
comes back if the worker dies, and moves to a dead-letter queue after a set number of tries.
Nothing here contacts AWS.
"""
import gzip
import hashlib
import io
import json
from awsflow.worker import process_event

BUCKET = "local-lake"


class WorkerKilled(BaseException):
    """Not an Exception on purpose: the worker must not be able to catch its own death."""


class LocalS3:
    def __init__(self):
        self.versions, self.objects, self.writes, self.kill_before = {}, {}, [], None

    def upload(self, key, body):
        version = hashlib.sha256(key.encode() + body).hexdigest()[:12]
        self.versions[key, version] = body
        return version

    def get_object(self, Bucket, Key, VersionId):
        body = self.versions[Key, VersionId]
        return {"ContentLength": len(body), "Body": io.BytesIO(body)}

    def put_object(self, Bucket, Key, Body, **_):
        if self.kill_before is not None and len(self.writes) >= self.kill_before:
            raise WorkerKilled(Key)
        self.writes.append(Key)
        self.objects[Key] = Body


class LocalQueue:
    def __init__(self, max_receives=3):
        self.waiting, self.dead, self.max_receives = [], [], max_receives

    def send(self, body):
        self.waiting.append({"body": body, "receives": 0})

    def redrive(self):
        self.waiting += [{"body": m["body"], "receives": 0} for m in self.dead]
        self.dead = []


def created_event(s3, key, body, when):
    return {"source": "aws.s3", "detail-type": "Object Created", "time": when,
            "detail": {"bucket": {"name": BUCKET}, "object": {"key": key, "version-id": s3.upload(key, body)}}}


def poll(queue, s3, kill_before=None):
    """One worker attempt. Returns done, failed, killed or dead."""
    message = queue.waiting.pop(0)
    message["receives"] += 1
    s3.writes, s3.kill_before = [], kill_before
    try:
        process_event(message["body"], s3, BUCKET)
        return "done"
    except (WorkerKilled, Exception) as exc:
        outcome = "killed" if isinstance(exc, WorkerKilled) else "failed"
    finally:
        s3.kill_before = None
    if message["receives"] >= queue.max_receives:
        queue.dead.append(message)
        return "dead"
    queue.waiting.append(message)
    return outcome


def read_all(s3):
    """What someone sees if they query the folder directly."""
    return sum(gzip.decompress(body).count(b"\n") for key, body in s3.objects.items() if key.startswith("silver/"))


def read_committed(s3):
    """What AWSFlow's own view shows: rows whose batch has a commit marker."""
    done = {key.split("/")[1][:-5] for key in s3.objects if key.startswith("commits/")}
    return sum(gzip.decompress(body).count(b"\n") for key, body in s3.objects.items() if key.startswith("silver/") and key.split("/")[-1].split(".")[0] in done)


def crash_everywhere(body, when="2025-01-08T00:00:00+00:00", key="bronze/requests.jsonl"):
    """Kill the worker before each of its writes in turn, look at the data, then let the retry finish."""
    clean = LocalS3()
    process_event(created_event(clean, key, body, when), clean, BUCKET)
    whole, order, cases = read_committed(clean), list(clean.writes), []
    for point, target in enumerate(order):
        s3, queue = LocalS3(), LocalQueue()
        queue.send(created_event(s3, key, body, when))
        killed = poll(queue, s3, kill_before=point)
        direct, committed = read_all(s3), read_committed(s3)
        retried = poll(queue, s3)
        queue.send(created_event(s3, key, body, when))
        poll(queue, s3)
        cases.append({"killed_before": target, "outcome": killed, "rows_seen_directly": direct, "rows_seen_committed": committed,
                      "retry": retried, "identical_after_retry_and_duplicate": s3.objects == clean.objects})
    return {"writes": len(order), "rows": whole, "cases": cases,
            "partial_reads_direct": sum(0 < c["rows_seen_directly"] < whole for c in cases),
            "partial_reads_committed": sum(c["rows_seen_committed"] not in (0, whole) for c in cases),
            "recovered": sum(c["identical_after_retry_and_duplicate"] for c in cases)}

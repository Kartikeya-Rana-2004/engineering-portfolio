import contextlib
import io
from pathlib import Path
import unittest
from awsflow.simulate import BUCKET, LocalQueue, LocalS3, crash_everywhere, created_event, poll, read_all, read_committed

ROOT = Path(__file__).resolve().parents[1]
RAW = (ROOT / "examples/requests.jsonl").read_bytes()
WHEN = "2025-01-08T00:00:00+00:00"


class SimulateTests(unittest.TestCase):
    def setUp(self):
        quiet = contextlib.redirect_stdout(io.StringIO())
        quiet.__enter__()
        self.addCleanup(quiet.__exit__, None, None, None)

    def test_no_crash_point_exposes_a_partial_batch(self):
        report = crash_everywhere(RAW)
        self.assertGreater(report["partial_reads_direct"], 0)
        self.assertEqual(report["partial_reads_committed"], 0)
        self.assertEqual(report["recovered"], report["writes"])

    def test_poison_message_is_set_aside_and_others_continue(self):
        s3, queue = LocalS3(), LocalQueue()
        queue.send(created_event(s3, "bronze/broken.jsonl", b"\xff\xfe not text", WHEN))
        queue.send(created_event(s3, "bronze/good.jsonl", RAW, WHEN))
        self.assertEqual([poll(queue, s3) for _ in range(4)], ["failed", "done", "failed", "dead"])
        self.assertEqual((len(queue.waiting), len(queue.dead), read_committed(s3)), (0, 1, 3))
        queue.redrive()
        self.assertEqual((len(queue.waiting), len(queue.dead)), (1, 0))

    def test_killed_worker_leaves_its_message_behind(self):
        s3, queue = LocalS3(), LocalQueue()
        queue.send(created_event(s3, "bronze/good.jsonl", RAW, WHEN))
        self.assertEqual(poll(queue, s3, kill_before=1), "killed")
        self.assertEqual((len(queue.waiting), read_committed(s3)), (1, 0))
        self.assertGreater(read_all(s3), 0)
        self.assertEqual(poll(queue, s3), "done")
        self.assertEqual(read_committed(s3), 3)


if __name__ == "__main__":
    unittest.main()

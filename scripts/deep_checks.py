"""Run the history, breakage, fault-search, crash and monitoring checks, and save what happened.

    python scripts/deep_checks.py --rows requests.json [--warehouse out.sqlite] [--cases out.json]

--rows is a JSON array or JSONL of NYC 311 requests, such as a CivicFlow bronze file.
"""
import argparse
from concurrent.futures import ProcessPoolExecutor
import contextlib
from datetime import datetime, timedelta
import gzip
import io
import json
from pathlib import Path
import sqlite3
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from awsflow.simulate import BUCKET, LocalQueue, LocalS3, crash_everywhere, created_event, poll, read_committed
from awsflow.worker import encode_jsonl
from civicflow.history import as_of, audit, load_snapshot, moment, open_history
from civicflow.pipeline import FIELDS
from contractwatch.breakages import measure
from contractwatch.core import check
from demandserve.monitor import from_evaluation, replay
from ledgerstream import chaos

NAMES = FIELDS.split(",")


def seen_at(rows, when):
    """What the source held at a moment, rebuilt from each request's own created and closed times.

    The city does not publish old copies of this table. An open request's in-between status
    is unknown, so it is written as Open.
    """
    out = []
    for row in rows:
        if moment(row["created_date"]) > when:
            continue
        closed = row.get("closed_date")
        out.append(row if closed and moment(closed) <= when else {**row, "closed_date": None, "status": "Open"})
    return out


def history(rows, final, warehouse):
    good, bad, reasons = check(rows, json.loads((ROOT / "contracts/nyc311.json").read_text()))
    start = datetime(2025, 1, 1, 6)
    times = [start + timedelta(hours=6 * i) for i in range(12)] + [datetime(2025, 1, 5) + timedelta(days=i) for i in range(10)]
    times += [datetime(2025, 1, 15) + timedelta(days=7 * i) for i in range(12)] + [datetime(2025, m, 1) for m in (5, 7, 9, 11)] + [datetime(2026, m, 1) for m in (1, 4, 7, 10)]
    connection, loads, wrong = open_history(str(warehouse) if warehouse else ":memory:"), [], 0
    for when in [t.isoformat() for t in times] + [final]:
        snapshot = good if when == final else seen_at(good, when)
        loads.append(load_snapshot(connection, snapshot, when))
    for when in [t.isoformat() for t in times]:
        truth = {r["unique_key"]: (r.get("closed_date") and moment(r["closed_date"]), r["status"]) for r in seen_at(good, when)}
        wrong += {k: (v["closed_date"] and moment(v["closed_date"]), v["status"]) for k, v in as_of(connection, when).items()} != truth
    again = load_snapshot(connection, good, final)["status"]
    versions = connection.execute("SELECT count(*) FROM request_history").fetchone()[0]
    report = {"execution": "real NYC 311 rows; past snapshots rebuilt from each row's created and closed times", "source_rows": len(rows), "rejected": len(bad), "reasons": reasons,
              "snapshots": len(loads), "versions": versions, "past_moments_rebuilt_wrongly": wrong, "second_load": again, "audit": audit(connection), "loads": loads}
    if warehouse:
        connection.executescript("""
        CREATE TABLE quarantine (unique_key TEXT PRIMARY KEY, created_date TEXT, closed_date TEXT, complaint_type TEXT, borough TEXT, reason TEXT);
        CREATE VIEW requests AS SELECT unique_key, created_date, closed_date, agency, complaint_type, borough, status,
          round((julianday(closed_date)-julianday(created_date))*24, 2) AS hours_to_close FROM request_history WHERE valid_to IS NULL;""")
        connection.executemany("INSERT INTO quarantine VALUES (?,?,?,?,?,?)", [(r["record"]["unique_key"], r["record"]["created_date"], r["record"].get("closed_date"), r["record"]["complaint_type"], r["record"]["borough"], ", ".join(r["errors"])) for r in bad])
    connection.close()
    return report


def job(args):
    design, seeds = args
    return chaos.search(design, seeds)


def faults():
    with ProcessPoolExecutor(max_workers=6) as pool:
        parts = list(pool.map(job, [("ledgerstream", range(i, i + 50)) for i in range(0, 600, 50)]))
    simple = [chaos.search(d, range(2000)) for d in ("dual_write", "at_least_once")]
    ours = {"design": "ledgerstream", "schedules": sum(p["schedules"] for p in parts), "disagreed": sum(p["disagreed"] for p in parts)}
    return {"execution": "ledgerstream runs the real SQLite outbox and projection; the other two are small in-memory models of common designs", "steps_per_schedule": 14, "designs": simple + [ours]}


def crashes(rows):
    clean, when, plans = rows, "2025-01-08T00:00:00+00:00", []
    report = crash_everywhere(encode_jsonl(clean))
    # The browser version replays the exact writes the real worker makes for these files.
    files = [(f"requests-{i + 1}.jsonl", encode_jsonl(clean[i * 2000:(i + 1) * 2000])) for i in range(6)]
    files += [("broken-half.jsonl", encode_jsonl([{**r, "created_date": "soon"} if i % 2 else r for i, r in enumerate(clean[:400])])), ("not-text.jsonl", b"\xff\xfe\x00")]
    for name, body in files:
        s3, queue = LocalS3(), LocalQueue()
        queue.send(created_event(s3, f"bronze/{name}", body, when))
        outcome = poll(queue, s3)
        plans.append({"file": name, "bytes": len(body), "outcome": outcome, "committed": read_committed(s3),
                      "writes": [{"key": k, "rows": gzip.decompress(s3.objects[k]).count(b"\n") if k.startswith("silver/") else 0, "bytes": len(s3.objects[k])} for k in s3.writes]})
    return {"execution": "real worker code against local stand-ins for S3 and SQS; not deployed to AWS", **report}, plans


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--rows", type=Path, required=True)
    parser.add_argument("--final", default="2026-12-24T00:00:00", help="when the rows were fetched")
    parser.add_argument("--warehouse", type=Path)
    parser.add_argument("--cases", type=Path, help="write inputs and answers for checking the browser versions")
    args = parser.parse_args()
    text = args.rows.read_text(encoding="utf8")
    rows = json.loads(text) if text.lstrip().startswith("[") else [json.loads(line) for line in text.splitlines() if line.strip()]
    rows = [{k: r[k] for k in NAMES if k in r} for r in rows]  # the contract refuses columns it doesn't know
    if args.warehouse:
        args.warehouse.unlink(missing_ok=True)
    save = lambda name, value: (ROOT / "evidence" / name).write_text(json.dumps(value, indent=2) + "\n", encoding="utf8")
    save("civicflow-history.json", history(rows, args.final, args.warehouse))
    batch = json.loads((ROOT / "contracts/nyc311-batch.json").read_text())
    save("contractwatch-breakages.json", {"execution": "12 kinds of damage done on purpose to real NYC 311 rows, one file of 500 at a time",
         "columns": ["files where something was noticed", "wrong rows loaded", "wrong rows made"], **measure(rows, batch)})
    with contextlib.redirect_stdout(io.StringIO()):
        crash_report, plans = crashes(rows)
    save("awsflow-crash-points.json", crash_report)
    save("ledgerstream-fault-search.json", faults())
    days = from_evaluation(json.loads((ROOT / "evidence/demandserve-evaluation.json").read_text(encoding="utf8")))
    runs = {str(c): replay(days, c) for c in (0.8, 0.9, 0.95)}
    watched = runs["0.9"]["days"]
    by_date = {d["date"]: d["yesterday"] for d in days}
    yesterday = round(sum(abs(d["actual"] - by_date[d["date"]]) for d in watched) / len(watched), 1)
    save("demandserve-monitoring.json", {"execution": "saved test predictions replayed in order; each day uses only earlier days", "always_yesterday_error": yesterday,
         "runs": {c: r["summary"] for c, r in runs.items()}, "alarms": [{k: d[k] for k in ("date", "alarm", "score", "actual", "predicted")} for d in watched if d["alarm"]]})
    if args.cases:
        schedules = [chaos.schedule(s) for s in range(300)]
        args.cases.write_text(json.dumps({"schedules": [[s, [chaos.run(d, s) for d in ("dual_write", "at_least_once")]] for s in schedules],
            "ledger": [[s, chaos.run("ledgerstream", s)] for s in schedules[:40]], "days": days, "monitor": {c: r["days"] for c, r in runs.items()}, "aws": plans}), encoding="utf8")


if __name__ == "__main__":
    main()

import json
from pathlib import Path
import sqlite3
import unittest
from civicflow.history import as_of, audit, load_snapshot, open_history

ROOT = Path(__file__).resolve().parents[1]
ROWS = [json.loads(line) for line in (ROOT / "examples/requests.jsonl").read_text().splitlines()]


class HistoryTests(unittest.TestCase):
    def setUp(self):
        self.db = open_history(":memory:")
        self.addCleanup(self.db.close)

    def test_old_version_is_closed_and_still_readable(self):
        load_snapshot(self.db, ROWS, "2025-01-03T00:00:00")
        moved = [{**ROWS[0], "borough": "QUEENS" if ROWS[0]["borough"] != "QUEENS" else "BRONX"}, *ROWS[1:]]
        report = load_snapshot(self.db, moved, "2025-01-04T00:00:00")
        self.assertEqual((report["added"], report["changed"], report["unchanged"]), (0, 1, len(ROWS) - 1))
        key = ROWS[0]["unique_key"]
        self.assertEqual(as_of(self.db, "2025-01-03T23:59:59")[key]["borough"], ROWS[0]["borough"])
        self.assertEqual(as_of(self.db, "2025-01-04T00:00:00")[key]["borough"], moved[0]["borough"])
        self.assertEqual(as_of(self.db, "2025-01-02T00:00:00"), {})
        self.assertEqual(set(audit(self.db).values()), {0})

    def test_same_snapshot_twice_changes_nothing(self):
        load_snapshot(self.db, ROWS, "2025-01-03T00:00:00")
        before = list(self.db.execute("SELECT * FROM request_history"))
        self.assertEqual(load_snapshot(self.db, ROWS, "2025-01-03T00:00:00")["status"], "already_loaded")
        self.assertEqual(before, list(self.db.execute("SELECT * FROM request_history")))

    def test_late_snapshot_is_refused(self):
        load_snapshot(self.db, ROWS, "2025-01-03T00:00:00")
        with self.assertRaises(ValueError):
            load_snapshot(self.db, ROWS[:1], "2025-01-02T00:00:00")

    def test_crash_halfway_keeps_the_old_state(self):
        load_snapshot(self.db, ROWS, "2025-01-03T00:00:00")
        before = list(self.db.execute("SELECT * FROM request_history"))
        with self.assertRaises(RuntimeError):
            load_snapshot(self.db, [{**row, "status": "Changed"} for row in ROWS], "2025-01-04T00:00:00", fail_after=2)
        self.assertEqual(before, list(self.db.execute("SELECT * FROM request_history")))

    def test_missing_rows_close_only_for_a_complete_extract(self):
        load_snapshot(self.db, ROWS, "2025-01-03T00:00:00")
        self.assertEqual(load_snapshot(self.db, ROWS[1:], "2025-01-04T00:00:00")["removed"], 0)
        self.assertEqual(load_snapshot(self.db, ROWS[1:], "2025-01-05T00:00:00", complete=True)["removed"], 1)
        self.assertNotIn(ROWS[0]["unique_key"], as_of(self.db, "2025-01-06T00:00:00"))

    def test_database_refuses_two_current_versions(self):
        load_snapshot(self.db, ROWS, "2025-01-03T00:00:00")
        row = list(self.db.execute("SELECT * FROM request_history LIMIT 1").fetchone())
        row[1] = "2025-02-01T00:00:00"
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("INSERT INTO request_history VALUES (?,?,?,?,?,?,?,?,?,?)", row)


if __name__ == "__main__":
    unittest.main()

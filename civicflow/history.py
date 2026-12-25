"""Keep every version of a request, so the warehouse can answer "what did we know then?".

Each version is valid from the moment it was observed until the next one replaces it
(a type 2 slowly changing dimension). The database itself refuses a second current
version of the same request, so a bug here fails loudly instead of double counting.
"""
import hashlib
import json
import sqlite3
from contractwatch.core import timestamp

TRACKED = ("created_date", "closed_date", "agency", "complaint_type", "borough", "status")
SCHEMA = """
CREATE TABLE IF NOT EXISTS request_history (
 unique_key TEXT NOT NULL, valid_from TEXT NOT NULL, valid_to TEXT,
 created_date TEXT NOT NULL, closed_date TEXT, agency TEXT NOT NULL, complaint_type TEXT NOT NULL,
 borough TEXT NOT NULL, status TEXT NOT NULL, content_hash TEXT NOT NULL,
 PRIMARY KEY (unique_key, valid_from), CHECK (valid_to IS NULL OR valid_to > valid_from)
);
CREATE UNIQUE INDEX IF NOT EXISTS one_current_version ON request_history(unique_key) WHERE valid_to IS NULL;
CREATE INDEX IF NOT EXISTS history_window ON request_history(valid_from, valid_to);
CREATE TABLE IF NOT EXISTS snapshots (
 observed_at TEXT PRIMARY KEY, source_sha256 TEXT NOT NULL, source_rows INTEGER NOT NULL,
 added INTEGER NOT NULL, changed INTEGER NOT NULL, unchanged INTEGER NOT NULL, removed INTEGER NOT NULL
);
"""


def moment(value):
    """One fixed-width text form, so that SQLite's text comparison is also time order."""
    return timestamp(value).replace(tzinfo=None).isoformat(timespec="seconds")


def open_history(path):
    connection = sqlite3.connect(path, isolation_level=None)
    connection.executescript(SCHEMA)
    return connection


def _digest(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True).encode()).hexdigest()


def load_snapshot(connection, rows, observed_at, complete=False, fail_after=None):
    """Apply one observation of the source in a single transaction.

    Set complete=True only when the extract holds every row in scope. Then a row that has
    disappeared is closed too. A partial extract must never be read as a deletion.
    """
    observed_at, checksum = moment(observed_at), _digest(rows)
    report = {"observed_at": observed_at, "source_rows": len(rows), "added": 0, "changed": 0, "unchanged": 0, "removed": 0}
    connection.execute("BEGIN IMMEDIATE")
    try:
        latest = connection.execute("SELECT observed_at, source_sha256 FROM snapshots ORDER BY observed_at DESC LIMIT 1").fetchone()
        if latest and latest[0] == observed_at and latest[1] == checksum:
            connection.execute("ROLLBACK")
            return {**report, "unchanged": len(rows), "status": "already_loaded"}
        if latest and observed_at <= latest[0]:
            raise ValueError("snapshots must arrive in time order")
        current = dict(connection.execute("SELECT unique_key, content_hash FROM request_history WHERE valid_to IS NULL"))
        seen = set()
        for index, row in enumerate(rows):
            key = row["unique_key"]
            if key in seen:
                raise ValueError("a snapshot holds each key once")
            seen.add(key)
            values = {name: row.get(name) or None for name in TRACKED}
            digest = _digest(values)
            if current.get(key) == digest:
                report["unchanged"] += 1
                continue
            if key in current:
                connection.execute("UPDATE request_history SET valid_to=? WHERE unique_key=? AND valid_to IS NULL", (observed_at, key))
            connection.execute("INSERT INTO request_history VALUES (?,?,NULL,?,?,?,?,?,?,?)", (key, observed_at, *[values[n] for n in TRACKED], digest))
            report["changed" if key in current else "added"] += 1
            if fail_after is not None and index + 1 >= fail_after:
                raise RuntimeError("injected crash during history load")
        if complete:
            gone = [(observed_at, key) for key in current if key not in seen]
            connection.executemany("UPDATE request_history SET valid_to=? WHERE unique_key=? AND valid_to IS NULL", gone)
            report["removed"] = len(gone)
        connection.execute("INSERT INTO snapshots VALUES (?,?,?,?,?,?,?)", (observed_at, checksum, len(rows), report["added"], report["changed"], report["unchanged"], report["removed"]))
        connection.execute("COMMIT")
    except BaseException:
        if connection.in_transaction:
            connection.execute("ROLLBACK")
        raise
    return {**report, "status": "completed"}


def as_of(connection, when):
    """Every request exactly as the warehouse knew it at that moment."""
    when = moment(when)
    names = ("unique_key",) + TRACKED
    query = f"SELECT {','.join(names)} FROM request_history WHERE valid_from<=? AND (valid_to IS NULL OR valid_to>?)"
    return {row[0]: dict(zip(names, row)) for row in connection.execute(query, (when, when))}


def audit(connection):
    """Problems that would make history wrong. Every number should be zero."""
    one = lambda sql: connection.execute(sql).fetchone()[0]
    return {
        "keys_with_two_current_versions": one("SELECT count(*) FROM (SELECT 1 FROM request_history WHERE valid_to IS NULL GROUP BY unique_key HAVING count(*)>1)"),
        "overlapping_versions": one("SELECT count(*) FROM request_history a JOIN request_history b ON a.unique_key=b.unique_key AND a.valid_from<b.valid_from AND (a.valid_to IS NULL OR a.valid_to>b.valid_from)"),
        "repeated_versions": one("SELECT count(*) FROM request_history a JOIN request_history b ON a.unique_key=b.unique_key AND a.valid_to=b.valid_from AND a.content_hash=b.content_hash"),
    }

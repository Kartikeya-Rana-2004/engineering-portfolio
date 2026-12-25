"""What a normal file looks like, and whether a new one is far from it.

A contract checks one row at a time. Some faults leave every row valid: half the file is
missing, a column turned empty, or every row has the same borough. Those only show when the
whole file is compared with one that was good.
"""
from collections import Counter
from .core import timestamp

GROUPS_MAX = 50


def _is_time(value):
    try:
        timestamp(value)
        return True
    except ValueError:
        return False


def habits(rows):
    result = {"rows": len(rows), "empty": {}, "shares": {}}
    for field in sorted({key for row in rows for key in row}):
        values = [row.get(field) for row in rows]
        full = [v for v in values if v not in (None, "")]
        result["empty"][field] = 1 - len(full) / len(rows)
        counts = Counter(v for v in full if isinstance(v, str))
        if full and sum(counts.values()) == len(full) and len(counts) <= GROUPS_MAX and not _is_time(full[0]):
            result["shares"][field] = {k: n / len(full) for k, n in sorted(counts.items())}
    return result


def moved(before, after):
    """How much of the file would have to change group to match. 0 is the same, 1 is nothing in common."""
    return sum(abs(before.get(k, 0) - after.get(k, 0)) for k in {**before, **after}) / 2


def compare(before, after, empty=0.1, shares=0.35, size=2.0):
    alarms = []
    if not before["rows"] / size <= after["rows"] <= before["rows"] * size:
        alarms.append({"field": None, "alarm": "size", "was": before["rows"], "now": after["rows"]})
    for field, was in before["empty"].items():
        now = after["empty"].get(field, 1.0)
        if now - was > empty:
            alarms.append({"field": field, "alarm": "empty", "was": was, "now": now})
    for field, was in before["shares"].items():
        now = after["shares"].get(field)
        if now is not None and moved(was, now) > shares:
            alarms.append({"field": field, "alarm": "shares", "was": 0.0, "now": moved(was, now)})
    return alarms

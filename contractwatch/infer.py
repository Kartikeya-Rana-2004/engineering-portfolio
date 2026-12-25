"""Write a first contract from rows you already trust.

    python -m contractwatch.infer examples/requests.jsonl

The result is a draft for a person to read. A sample can't show every value that is
allowed, so a rule is only proposed when every row in the sample follows it.
"""
import json
import math
import sys
from pathlib import Path
from .core import timestamp

LIST_MAX = 12  # a field with more different values than this isn't treated as a list


def kind(values):
    if all(isinstance(v, int) and not isinstance(v, bool) for v in values):
        return "integer"
    if all(isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v) for v in values):
        return "number"
    if not all(isinstance(v, str) for v in values):
        return None
    try:
        for v in values:
            timestamp(v)
        return "timestamp"
    except ValueError:
        return "string"


def infer(rows, name="draft"):
    rows = [r for r in rows if isinstance(r, dict)]
    if not rows:
        raise ValueError("a contract needs at least one row")
    fields, mixed = {}, []
    for field in dict.fromkeys(key for row in rows for key in row):
        values = [row[field] for row in rows if row.get(field) not in (None, "")]
        found = kind(values) if values else None
        if found is None:
            mixed.append(field)
            continue
        rule = {"type": found}
        if len(values) == len(rows):
            rule["required"] = True
        if found == "string" and 1 < len(set(values)) <= LIST_MAX and len(values) >= 5 * len(set(values)):
            rule["enum"] = sorted(set(values))
        if found in ("integer", "number") and min(values) >= 0:
            rule["min"] = 0
        fields[field] = rule
    if mixed:
        raise ValueError("no single type for: " + ", ".join(mixed))
    contract = {"name": name, "unknown_fields": "reject", "fields": fields}
    unique = [f for f, rule in fields.items() if rule.get("required") and rule["type"] in ("string", "integer")
              and len(rows) > 1 and len({row[f] for row in rows}) == len(rows)]
    if unique:
        contract["unique"] = unique[:1]  # the first one is almost always the id
    times = [f for f, rule in fields.items() if rule["type"] == "timestamp"]
    order = []
    for left in times:
        for right in times:
            pairs = [(row[left], row[right]) for row in rows if row.get(left) and row.get(right)]
            try:
                if left != right and pairs and all(timestamp(a) >= timestamp(b) for a, b in pairs) \
                        and any(timestamp(a) > timestamp(b) for a, b in pairs):
                    order.append({"left": left, "right": right, "op": "gte"})
            except TypeError:  # one has a time zone and the other doesn't
                continue
    if order:
        contract["comparisons"] = order
    return contract


if __name__ == "__main__":
    lines = Path(sys.argv[1]).read_text(encoding="utf8").splitlines()
    print(json.dumps(infer([json.loads(line) for line in lines if line.strip()]), indent=2))

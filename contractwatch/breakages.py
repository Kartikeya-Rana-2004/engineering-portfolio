"""Break a good file on purpose, and see which checks notice.

A check that has never failed hasn't been tested. Each breakage here is something that happens
to real files. The same broken file goes past four sets of checks:

    nothing    every row is loaded
    types      a value that is present must have the declared type
    contract   the whole contract: names, required values, allowed values, order and repeats
    habits     the contract, then the whole file against the last good one
"""
from datetime import datetime, timedelta
from .core import check, timestamp
from .habits import compare, habits

LEVELS = ("nothing", "types", "contract", "habits")


def _set(**change):
    return lambda row: {**row, **{k: f(row) for k, f in change.items()}}


def _rename(row):
    return {("boro" if k == "borough" else k): v for k, v in row.items()}


def _shift(field, **by):
    return lambda row: row.get(field) and (timestamp(row[field]) + timedelta(**by)).isoformat(timespec="milliseconds")


def _american(row):
    return datetime.strftime(timestamp(row["created_date"]), "%m/%d/%Y %I:%M:%S %p")


BREAKAGES = {
    "renamed": _rename,
    "extra": _set(priority=lambda r: "normal"),
    "numbers": _set(unique_key=lambda r: int(r["unique_key"])),
    "american": _set(created_date=_american),
    "backwards": _set(closed_date=lambda r: (timestamp(r["created_date"]) - timedelta(days=1)).isoformat(timespec="milliseconds")),
    "blank": _set(borough=lambda r: ""),
    "spelling": _set(borough=lambda r: r["borough"].title()),
    "twice": None,
    "unclosed": _set(closed_date=lambda r: None),
    "default": _set(borough=lambda r: "BRONX"),
    "missing": None,
    "clock": _set(created_date=_shift("created_date", hours=-5), closed_date=_shift("closed_date", hours=-5)),
}


def picked(n, share):
    """Spread the damage evenly through the file, the same rows every time."""
    return {i for i in range(n) if (i * 61) % n < round(n * share)}


def damage(rows, name, share):
    """The broken file, and for each row whether it is wrong. Rows left out are counted apart."""
    hit = picked(len(rows), share)
    if name == "missing":
        return [r for i, r in enumerate(rows) if i not in hit], [False] * (len(rows) - len(hit)), len(hit)
    if name == "twice":
        extra = [dict(rows[i]) for i in sorted(hit)]
        return rows + extra, [False] * len(rows) + [True] * len(extra), 0
    out = [BREAKAGES[name](r) if i in hit else r for i, r in enumerate(rows)]
    return out, [a != b for a, b in zip(rows, out)], 0


def _types_only(contract):
    fields = {name: {"type": rule["type"]} for name, rule in contract["fields"].items()}
    return {"unknown_fields": "allow", "fields": fields}


def load(rows, wrong, left_out, contract, level, usual=None):
    """What reaches the table: rows loaded, wrong rows among them, and whether anyone was told."""
    if level == "nothing":
        kept, alarms, reasons = range(len(rows)), [], {}
    else:
        rejected = check(rows, contract if level != "types" else _types_only(contract))
        reasons = rejected[2]
        out = {r["index"] for r in rejected[1]}
        kept = [i for i in range(len(rows)) if i not in out]
        alarms = compare(usual, habits(rows)) if level == "habits" else []
    if alarms:
        kept = []
    return {"loaded": len(kept), "wrong": sum(wrong[i] for i in kept) + (0 if alarms else left_out),
            "stopped": bool(alarms), "noticed": bool(alarms or reasons), "reasons": reasons, "alarms": alarms}


def measure(rows, contract, size=500, shares=(0.02, 0.1, 0.5, 1.0)):
    rows = [{name: r.get(name) for name in contract["fields"]} for r in rows]
    batches = [rows[i:i + size] for i in range(0, len(rows) - size + 1, size)]
    clean = [check(b, contract)[0] for b in batches]
    usual = [habits(b) for b in clean]
    pairs = list(zip(usual, clean[1:]))
    result = {"files": len(pairs), "rows_per_file": size,
              "false_alarms": sum(load(b, [False] * len(b), 0, contract, "habits", u)["stopped"] for u, b in pairs),
              "good_rows_refused": sum(load(b, [False] * len(b), 0, contract, "habits", u)["loaded"] < len(b) for u, b in pairs),
              "breakages": {}}
    for name in BREAKAGES:
        result["breakages"][name] = {}
        for share in shares:
            row = {}
            for level in LEVELS:
                seen = [(load(*damage(b, name, share), contract, level, u), sum(damage(b, name, share)[1]) + damage(b, name, share)[2]) for u, b in pairs]
                row[level] = [sum(s["noticed"] for s, _ in seen), sum(s["wrong"] for s, _ in seen), sum(n for _, n in seen)]
            result["breakages"][name][str(share)] = row
    return result

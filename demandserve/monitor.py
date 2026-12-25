"""Watch a forecast after it ships: say how sure it is, notice when it breaks, and step aside.

Every decision for a day uses only the days before it, so replaying the past gives the
same answers the service would have given live.

  range     adaptive conformal intervals: widen after a miss, narrow after a hit
  alarm     one day far outside the usual error, or errors leaning one way for days
  fallback  after an alarm, serve "same as yesterday" until the model is the better guess again
"""
import math

WARMUP = 28


def quantile(values, q):
    """Smallest value with at least a share q of the data at or below it."""
    ordered = sorted(values)
    return ordered[min(len(ordered) - 1, max(0, math.ceil(q * len(ordered)) - 1))]


def replay(days, coverage=0.9, step=0.05, window=60, spike=4.0, lean=6.0, cooldown=7):
    """days: dicts with date, actual, predicted and yesterday, in order."""
    if not 0.5 <= coverage < 1:
        raise ValueError("coverage must be from 0.5 up to 1")
    if len(days) <= WARMUP:
        raise ValueError("more days are needed than the warm-up uses")
    miss, errors, out = 1 - coverage, [], []
    level, high, low, fallback = miss, 0.0, 0.0, False
    since = 0
    for day in days:
        error, row = day["actual"] - day["predicted"], None
        if len(errors) >= WARMUP:
            recent = [e for e in errors[-window:]]
            center = quantile(recent, 0.5)
            spread = max(1.0, quantile([abs(e - center) for e in recent], 0.5) * 1.4826)
            half = quantile([abs(e) for e in recent], min(1.0, max(0.0, 1 - level))) if level > 0 else max(abs(e) for e in recent) * 1.5
            serving = day["yesterday"] if fallback else day["predicted"]
            low_edge, high_edge = max(0.0, day["predicted"] - half), day["predicted"] + half
            inside = low_edge <= day["actual"] <= high_edge
            z = (error - center) / spread
            high, low = max(0.0, high + z - 0.75), max(0.0, low - z - 0.75)
            reason = "spike" if abs(z) >= spike else "lean" if max(high, low) >= lean else None
            row = {"date": day["date"], "actual": day["actual"], "predicted": day["predicted"], "served": serving, "low": round(low_edge, 1), "high": round(high_edge, 1),
                   "inside": inside, "score": round(z, 2), "alarm": reason, "fallback": fallback}
            level = level + step * (miss - (0 if inside else 1))
            if reason:
                high = low = 0.0
                fallback, since = True, 0
            elif fallback:
                since += 1
                last = days[max(0, len(errors) - cooldown + 1):len(errors) + 1]
                ours = sum(abs(d["actual"] - d["predicted"]) for d in last)
                theirs = sum(abs(d["actual"] - d["yesterday"]) for d in last)
                if since >= cooldown and ours <= theirs:
                    fallback = False
        errors.append(error)
        if row:
            out.append(row)
    n, mean = len(out), lambda key: round(sum(abs(r["actual"] - r[key]) for r in out) / len(out), 1)
    return {"days": out, "summary": {"days": n, "target_coverage": coverage, "coverage": round(sum(r["inside"] for r in out) / n, 3),
            "average_width": round(sum(r["high"] - r["low"] for r in out) / n, 1), "alarms": sum(bool(r["alarm"]) for r in out),
            "fallback_days": sum(r["fallback"] for r in out), "model_error": mean("predicted"), "served_error": mean("served")}}


def from_evaluation(evidence):
    """The saved test predictions, with the real count from the day before beside each one."""
    rows = evidence["test_predictions"]
    return [{**row, "yesterday": before["actual"]} for before, row in zip(rows, rows[1:])]

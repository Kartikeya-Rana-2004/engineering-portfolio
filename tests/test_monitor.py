import json
from pathlib import Path
import random
import unittest
from demandserve.monitor import WARMUP, from_evaluation, replay

ROOT = Path(__file__).resolve().parents[1]
DAYS = from_evaluation(json.loads((ROOT / "evidence/demandserve-evaluation.json").read_text(encoding="utf8")))


def steady(n, seed=1, shift_at=None):
    rng, out, before = random.Random(seed), [], 5000
    for i in range(n):
        actual = 5000 + rng.gauss(0, 300) - (1500 if shift_at is not None and i >= shift_at else 0)
        out.append({"date": str(i), "actual": actual, "predicted": 5000, "yesterday": before})
        before = actual
    return out


class MonitorTests(unittest.TestCase):
    def test_no_day_uses_its_own_or_later_results(self):
        full, cut = replay(DAYS)["days"], replay(DAYS[:90])["days"]
        self.assertEqual(full[: len(cut)], cut)
        changed = [dict(d) for d in DAYS[:90]]
        changed[-1]["actual"] = 1
        last, before = replay(changed)["days"][-1], cut[-1]
        self.assertEqual([last[k] for k in ("low", "high", "served", "fallback")], [before[k] for k in ("low", "high", "served", "fallback")])

    def test_ranges_hold_close_to_their_promise(self):
        for coverage in (0.8, 0.9):
            self.assertAlmostEqual(replay(steady(1500), coverage)["summary"]["coverage"], coverage, delta=0.03)
            self.assertAlmostEqual(replay(DAYS, coverage)["summary"]["coverage"], coverage, delta=0.06)

    def test_hurricane_sandy_raises_the_alarm(self):
        by_date = {d["date"]: d for d in replay(DAYS)["days"]}
        self.assertEqual(by_date["2012-10-29"]["alarm"], "spike")
        self.assertTrue(by_date["2012-10-30"]["fallback"])

    def test_quiet_series_rarely_alarms_and_a_lasting_shift_does(self):
        self.assertLessEqual(replay(steady(400))["summary"]["alarms"], 4)
        shifted = replay(steady(120, shift_at=80))["days"]
        self.assertTrue(any(d["alarm"] for d in shifted if 80 <= int(d["date"]) < 86))

    def test_bad_settings_are_refused(self):
        with self.assertRaises(ValueError):
            replay(DAYS, 1.0)
        with self.assertRaises(ValueError):
            replay(DAYS[:WARMUP])


if __name__ == "__main__":
    unittest.main()

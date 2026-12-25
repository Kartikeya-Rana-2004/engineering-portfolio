import json
from pathlib import Path
import unittest
from contractwatch.breakages import BREAKAGES, damage, load
from contractwatch.core import check, validate, validate_contract
from contractwatch.habits import compare, habits, moved
from contractwatch.infer import infer

ROOT = Path(__file__).resolve().parents[1]
CONTRACT = json.loads((ROOT / "contracts/nyc311-batch.json").read_text())
BOROUGHS = ["BRONX", "BROOKLYN", "QUEENS", "MANHATTAN"]


def day(n, first=0):
    return [{"unique_key": str(1000 + first + i), "created_date": f"2025-01-01T{i % 24:02d}:00:00.000", "closed_date": f"2025-01-02T{i % 24:02d}:00:00.000",
             "agency": "NYPD", "complaint_type": "Noise", "borough": BOROUGHS[i % 4], "status": "Closed"} for i in range(n)]


class BreakageTests(unittest.TestCase):
    def setUp(self):
        self.good, self.rows = habits(day(200)), day(200, 200)

    def run_level(self, name, level, share=1.0):
        return load(*damage(self.rows, name, share), CONTRACT, level, self.good)

    def test_good_file_passes_every_level(self):
        for level in ("nothing", "types", "contract", "habits"):
            r = load(self.rows, [False] * 200, 0, CONTRACT, level, self.good)
            self.assertEqual((r["loaded"], r["noticed"]), (200, False))

    def test_contract_stops_row_faults(self):
        for name in ("renamed", "extra", "numbers", "american", "backwards", "blank", "spelling", "twice"):
            for share in (0.02, 0.5, 1.0):
                self.assertEqual(self.run_level(name, "contract", share)["wrong"], 0, (name, share))

    def test_whole_file_faults_need_habits(self):
        for name in ("unclosed", "default", "missing"):
            self.assertFalse(self.run_level(name, "contract")["noticed"], name)
            self.assertTrue(self.run_level(name, "habits")["stopped"], name)

    def test_known_gap(self):
        self.assertFalse(self.run_level("clock", "habits")["noticed"])

    def test_damage_is_repeatable_and_leaves_the_original_alone(self):
        before = json.dumps(self.rows)
        for name in BREAKAGES:
            self.assertEqual(damage(self.rows, name, 0.3), damage(self.rows, name, 0.3))
        self.assertEqual(json.dumps(self.rows), before)

    def test_duplicate_keeps_the_first(self):
        accepted, rejected, reasons = check([self.rows[0], self.rows[1], self.rows[0]], CONTRACT)
        self.assertEqual((len(accepted), rejected[0]["index"], reasons), (2, 2, {"unique_key:duplicate": 1}))

    def test_unique_must_name_a_field(self):
        with self.assertRaises(ValueError):
            validate_contract({"fields": {"a": {"type": "string"}}, "unique": ["b"]})


class DraftTests(unittest.TestCase):
    def test_draft_accepts_its_own_rows(self):
        draft = validate_contract(infer(day(60)))
        self.assertEqual(check(day(60), draft)[1], [])
        self.assertEqual(draft["unique"], ["unique_key"])
        self.assertEqual(draft["comparisons"], [{"left": "closed_date", "right": "created_date", "op": "gte"}])
        self.assertEqual(draft["fields"]["borough"]["enum"], sorted(BOROUGHS))

    def test_draft_refuses_mixed_types(self):
        with self.assertRaises(ValueError):
            infer([{"a": 1}, {"a": "x"}])

    def test_draft_numbers(self):
        draft = infer([{"id": 1, "price": 2.5}, {"id": 2, "price": 3}])
        self.assertEqual((draft["fields"]["price"], draft["fields"]["id"]["type"]), ({"type": "number", "required": True, "min": 0}, "integer"))
        self.assertIn("price:min", validate({"id": 3, "price": -1}, draft))


class HabitTests(unittest.TestCase):
    def test_moved(self):
        self.assertEqual(moved({"a": 1.0}, {"b": 1.0}), 1.0)
        self.assertEqual(moved({"a": 0.5, "b": 0.5}, {"a": 0.5, "b": 0.5}), 0)

    def test_size(self):
        self.assertEqual([a["alarm"] for a in compare(habits(day(200)), habits(day(90)))], ["size"])


if __name__ == "__main__":
    unittest.main()

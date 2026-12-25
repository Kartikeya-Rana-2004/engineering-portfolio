import unittest
from unittest.mock import patch
from ledgerstream import chaos
from ledgerstream.core import Projection


class ChaosTests(unittest.TestCase):
    def test_a_seed_always_gives_the_same_run(self):
        self.assertEqual(chaos.schedule(7), chaos.schedule(7))
        self.assertNotEqual(chaos.schedule(7), chaos.schedule(8))

    def test_ledgerstream_survives(self):
        report = chaos.search("ledgerstream", range(12))
        self.assertEqual(report["disagreed"], 0, report)

    def test_simple_designs_fail_for_the_expected_reason(self):
        dual, twice = chaos.search("dual_write", range(200)), chaos.search("at_least_once", range(200))
        self.assertEqual([s[0] for s in dual["shortest_cause"]], ["save_crash"])
        self.assertEqual([s[0] for s in twice["shortest_cause"]], ["save", "deliver_again"])

    def test_the_search_notices_when_ledgerstream_is_broken(self):
        """A test that cannot fail proves nothing, so skip half of every batch and expect to be caught."""
        real = Projection.apply
        with patch.object(Projection, "apply", lambda self, events, fail_after=None: real(self, events[: len(events) // 2], None)):
            self.assertGreater(chaos.search("ledgerstream", range(4))["disagreed"], 0)


if __name__ == "__main__":
    unittest.main()

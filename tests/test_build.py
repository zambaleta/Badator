from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from build import calendar_coverage, metro_views, mode_for, seconds
from realtime import decode, fields, signed32


class ImportTests(unittest.TestCase):
    def test_times_after_midnight(self):
        self.assertEqual(seconds("25:10:30"), 90630)

    def test_modes(self):
        tram = {"agency_id": "ES:Euskotren:Operator:EUS_TrBi:", "route_type": "0"}
        self.assertEqual(mode_for("euskotren", tram), "tranvia")
        self.assertIsNone(mode_for("euskotren", {**tram, "agency_id": "other", "route_short_name": "TG1"}))
        self.assertEqual(mode_for("bizkaibus", {"route_type": "3"}), "bizkaibus")

    def test_metro_combined_view_retains_common_short_trips(self):
        combined = {"7": ["Abando", "", [["one"], ["two"], ["common"]]],
                    "30": ["Plentzia", "", [["one"]]], "42": ["Kabiezes", "", [["two"]]]}
        boards = {"MB": combined}
        trips = {"MB": {name: ["service", "0"] for name in ("one", "two", "common")}}
        routes = {"MB": {"route_id": "MB"}}
        metro_views(boards, trips, routes)
        self.assertEqual(len(boards["MB"]["7"][2]), 3)
        self.assertEqual(boards["MB-L1"]["7"][2], [["one"]])
        self.assertEqual(boards["MB-L2"]["7"][2], [["two"]])
        self.assertEqual(routes["MB-L2"]["route_id"], "MB")
        self.assertTrue(routes["MB"]["preferred"])

    def test_calendar_coverage_without_feed_info(self):
        calendar = {"regular": ["20261201", "20261231", [1] * 7, {}],
                    "extra": ["", "", [0] * 7, {"20270101": 1}]}
        self.assertEqual(calendar_coverage({}, calendar), ("20261201", "20270101"))
        self.assertEqual(calendar_coverage({"feed_end_date": "20261225"}, calendar),
                         ("20261201", "20261225"))

    def test_minimal_full_gtfs_rt_header(self):
        self.assertEqual(decode(bytes.fromhex("0a070a03322e30187b")),
                         {"timestamp": 123, "trips": [], "alerts": []})
        with self.assertRaises(ValueError):
            decode(bytes.fromhex("0a050a03322e30"))
        with self.assertRaises(ValueError):
            fields(bytes.fromhex("0a0200"))
        self.assertEqual(signed32(2**64 - 65), -65)


if __name__ == "__main__":
    unittest.main()

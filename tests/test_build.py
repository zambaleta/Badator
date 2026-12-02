from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from build import mode_for, seconds
from realtime import decode, fields, signed32


class ImportTests(unittest.TestCase):
    def test_times_after_midnight(self):
        self.assertEqual(seconds("25:10:30"), 90630)

    def test_modes(self):
        tram = {"agency_id": "ES:Euskotren:Operator:EUS_TrBi:", "route_type": "0"}
        self.assertEqual(mode_for("euskotren", tram), "tranvia")
        self.assertIsNone(mode_for("euskotren", {**tram, "agency_id": "other", "route_short_name": "TG1"}))
        self.assertEqual(mode_for("bizkaibus", {"route_type": "3"}), "bizkaibus")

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

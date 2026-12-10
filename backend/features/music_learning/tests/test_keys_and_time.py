import unittest

from shared.http import local_date_for, json_response
from shared.keys import performance_key, score_key, stat_day_key


class KeysAndTimeTest(unittest.TestCase):
    def test_score_chunks_are_zero_padded(self):
        self.assertEqual(score_key("song", 7), "SCORE#song#0007")

    def test_performance_key_is_time_ordered(self):
        self.assertTrue(
            performance_key("2026-12-09T10:00:00Z", "a")
            < performance_key("2026-12-09T10:01:00Z", "b")
        )

    def test_day_key(self):
        self.assertEqual(stat_day_key("2026-12-09"), "STAT#DAY#2026-12-09")

    def test_local_date_uses_timezone(self):
        self.assertEqual(
            local_date_for("2026-12-09T02:00:00Z", "America/New_York"),
            "2026-12-08",
        )

    def test_json_response_serializes(self):
        response = json_response(200, {"ok": True})
        self.assertEqual(response["statusCode"], 200)
        self.assertEqual(response["headers"]["Content-Type"], "application/json")


if __name__ == "__main__":
    unittest.main()

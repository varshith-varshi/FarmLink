import unittest

from main import (
    ForecastRequest,
    Listing,
    Observation,
    RecommendationRequest,
    forecast_demand,
    parse_listing_text,
    rank_listings,
    resolve_transcription_language,
    transcript_script_matches_language,
)


class FarmLinkAiTests(unittest.TestCase):
    def test_auto_language_selection_leaves_detection_enabled(self):
        self.assertIsNone(resolve_transcription_language("auto"))

    def test_supported_language_can_be_forced(self):
        self.assertEqual(resolve_transcription_language("kn"), "kn")
        self.assertEqual(resolve_transcription_language("hi"), "hi")
        self.assertEqual(resolve_transcription_language("te"), "te")
        self.assertEqual(resolve_transcription_language("en"), "en")

    def test_unsupported_language_is_rejected(self):
        from fastapi import HTTPException
        with self.assertRaises(HTTPException):
            resolve_transcription_language("xx")

    def test_transcript_script_mismatch_is_detected(self):
        self.assertFalse(transcript_script_matches_language("यह हिंदी है", "te"))
        self.assertFalse(transcript_script_matches_language("ఇది తెలుగు", "hi"))
        self.assertTrue(transcript_script_matches_language("ఇది తెలుగు", "te"))
        self.assertTrue(transcript_script_matches_language("ಇದು ಕನ್ನಡ", "kn"))

    def test_voice_parser_extracts_listing_fields(self):
        parsed = parse_listing_text("I have 100 kilograms of mangoes in Mysore at ₹30 per kg")
        self.assertEqual(parsed["crop"], "mango")
        self.assertEqual(parsed["quantity"], 100.0)
        self.assertEqual(parsed["unit"], "kg")
        self.assertEqual(parsed["price_per_unit"], 30.0)
        self.assertEqual(parsed["location"], "Mysore")

    def test_recommender_ranks_best_match_first(self):
        payload = RecommendationRequest(
            crop="mango",
            location="Mysore",
            quantity=50,
            max_price=40,
            listings=[
                Listing(id="best", crop="mango", quantity=100, unit="kg", price_per_unit=30, location="Mysore"),
                Listing(id="other", crop="onion", quantity=100, unit="kg", price_per_unit=10, location="Mysore"),
            ],
        )
        ranked = rank_listings(payload)
        self.assertEqual(ranked[0]["id"], "best")
        self.assertTrue(ranked[0]["reasons"])

    def test_recommender_does_not_compare_different_units(self):
        payload = RecommendationRequest(
            crop="mango",
            quantity=100,
            unit="MT",
            max_price=40,
            listings=[Listing(id="kg-listing", crop="mango", quantity=100, unit="kg", price_per_unit=30)],
        )
        ranked = rank_listings(payload)
        self.assertEqual(ranked[0]["match_score"], 50)
        self.assertTrue(any("unit differs" in reason for reason in ranked[0]["reasons"]))

    def test_forecast_uses_baseline_for_short_history(self):
        payload = ForecastRequest(crop="mango", unit="kg", observations=[
            Observation(period="2026-01", demand=20),
            Observation(period="2026-02", demand=30),
            Observation(period="2026-03", demand=25),
        ])
        result = forecast_demand(payload)
        self.assertFalse(result["machine_learning"])
        self.assertEqual(result["unit"], "kg")
        self.assertEqual(len(result["forecast"]), 3)

    def test_forecast_trains_random_forest_with_sufficient_history(self):
        payload = ForecastRequest(crop="mango", unit="kg", observations=[
            Observation(period=f"2026-{month:02d}", demand=(40 + (month % 4) * 7 if month % 2 == 0 else 0))
            for month in range(1, 13)
        ])
        result = forecast_demand(payload)
        self.assertTrue(result["machine_learning"])
        self.assertEqual(result["model"], "RandomForestRegressor")
        self.assertEqual(len(result["forecast"]), 3)


if __name__ == "__main__":
    unittest.main()

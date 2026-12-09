import unittest

from speech import LANGUAGES, SpeechPipelineError, _normalize_transcription, split_translation_text, validate_language


class IndicSpeechTests(unittest.TestCase):
    def test_exposes_all_22_indicconformer_languages(self):
        self.assertEqual(len(LANGUAGES), 22)
        self.assertEqual(LANGUAGES["kn"]["translation"], "kan_Knda")
        self.assertEqual(LANGUAGES["hi"]["translation"], "hin_Deva")

    def test_rejects_unknown_language_codes(self):
        with self.assertRaises(SpeechPipelineError) as context:
            validate_language("en")
        self.assertEqual(context.exception.status_code, 422)

    def test_normalizes_asr_output_shapes(self):
        self.assertEqual(_normalize_transcription("  ಬೆಳೆ ಚೆನ್ನಾಗಿದೆ  "), "ಬೆಳೆ ಚೆನ್ನಾಗಿದೆ")
        self.assertEqual(_normalize_transcription(["ಬೆಳೆ", "ignored"]), "ಬೆಳೆ")
        self.assertEqual(_normalize_transcription({"text": "ನೀರು ಬೇಕು"}), "ನೀರು ಬೇಕು")

    def test_splits_long_translation_without_dropping_words(self):
        source = "ಮೊದಲ ವಾಕ್ಯ. " + ("ರೈತನಿಗೆ ನೀರು ಬೇಕಾಗಿದೆ " * 50) + "ಕೊನೆಯ ವಾಕ್ಯ."
        chunks = split_translation_text(source, max_chars=80)
        self.assertGreater(len(chunks), 2)
        self.assertTrue(all(len(chunk) <= 80 for chunk in chunks))
        reconstructed = " ".join(chunks)
        for word in ("ಮೊದಲ", "ವಾಕ್ಯ", "ರೈತನಿಗೆ", "ನೀರು", "ಬೇಕಾಗಿದೆ", "ಕೊನೆಯ"):
            self.assertIn(word, reconstructed)

    def test_rejects_empty_translation_and_excessive_input(self):
        self.assertEqual(split_translation_text("   "), [])
        with self.assertRaises(SpeechPipelineError) as context:
            split_translation_text("x" * 5001)
        self.assertEqual(context.exception.status_code, 413)


if __name__ == "__main__":
    unittest.main()

"""The speech normaliser against the examples in the Medoro voice brief (currency, times, dates, acronyms, HRMS terms)."""
import pytest

from app.speech import Normalizer

N = Normalizer()


@pytest.mark.parametrize("text, must_contain", [
    ("₹15,000 aapke account mein credit hoga", "पंद्रह हज़ार रुपये"),
    ("आपकी सैलरी ₹45,000 है", "पैंतालीस हज़ार रुपये"),
    ("Meeting 10:30 AM par hai", "साढ़े दस"),
    ("Monday, 2 December ko leave hai", "दो दिसंबर"),
    ("HRMS mein GST, PF, ESI, UAN aur KYC ka section hai", "एच आर एम एस"),
    ("HRMS mein GST, PF, ESI, UAN aur KYC ka section hai", "के वाई सी"),
    ("Aapka attendance aur payroll theek hai", "अटेंडेंस"),
    ("Medoro AI aapki madad karegi", "मेडोरो"),
    ("Casual leave 4 bachi hain, EMP1023", "ई एम पी एक शून्य दो तीन"),
])
def test_brief_examples(text, must_contain):
    spoken, _lang = N.to_speech(text)
    assert must_contain in spoken


def test_english_stays_english_not_transliterated():
    spoken, lang = N.to_speech("Your net pay is ready and your leave is approved.")
    assert lang == "en" and "net pay" in spoken

"""Deterministic number extraction for Roman Urdu, Urdu script and English.

Used to check that the amount the model returned is actually in the sentence
(AMOUNT_NOT_IN_TEXT). It never decides an amount on its own.
"""
import re
from fractions import Fraction

from app.services.matcher import _fold

_UNITS = {
    # Roman Urdu
    "ek": 1, "aik": 1, "do": 2, "teen": 3, "tin": 3, "char": 4, "chaar": 4,
    "panch": 5, "paanch": 5, "panj": 5, "chay": 6, "chhe": 6, "che": 6, "chah": 6, "chhay": 6,
    "saat": 7, "sat": 7, "aath": 8, "ath": 8, "aat": 8, "nau": 9, "no": 9, "das": 10, "dus": 10,
    "gyarah": 11, "gyara": 11, "giara": 11, "barah": 12, "baara": 12, "bara": 12, "baarah": 12,
    "terah": 13, "tera": 13, "chaudah": 14, "chauda": 14, "chodah": 14, "pandrah": 15,
    "pandra": 15, "pundrah": 15, "solah": 16, "sola": 16, "satrah": 17, "satra": 17,
    "atharah": 18, "athara": 18, "unnees": 19, "unees": 19, "bees": 20, "bis": 20,
    "pachees": 25, "pacchees": 25, "tees": 30, "chalees": 40, "chalis": 40, "pachaas": 50,
    "pachas": 50, "sath": 60, "sattar": 70, "assi": 80, "nabbay": 90, "nabbe": 90,
    # English
    "one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7, "eight": 8,
    "nine": 9, "ten": 10, "eleven": 11, "twelve": 12, "thirteen": 13, "fourteen": 14,
    "fifteen": 15, "sixteen": 16, "seventeen": 17, "eighteen": 18, "nineteen": 19,
    "twenty": 20, "thirty": 30, "forty": 40, "fifty": 50, "sixty": 60, "seventy": 70,
    "eighty": 80, "ninety": 90,
    # Urdu script
    "ایک": 1, "دو": 2, "تین": 3, "چار": 4, "پانچ": 5, "چھ": 6, "سات": 7, "آٹھ": 8, "نو": 9,
    "دس": 10, "گیارہ": 11, "بارہ": 12, "تیرہ": 13, "چودہ": 14, "پندرہ": 15, "سولہ": 16,
    "سترہ": 17, "اٹھارہ": 18, "انیس": 19, "بیس": 20, "پچیس": 25, "تیس": 30, "چالیس": 40,
    "پچاس": 50, "ساٹھ": 60, "ستر": 70, "اسی": 80, "نوے": 90,
}
_FRACTIONS = {"dhai": Fraction(5, 2), "dhaai": Fraction(5, 2), "ڈھائی": Fraction(5, 2),
              "dedh": Fraction(3, 2), "dairh": Fraction(3, 2), "ڈیڑھ": Fraction(3, 2)}
_MODIFIERS = {"saadhe": Fraction(1, 2), "sadhe": Fraction(1, 2), "sarhe": Fraction(1, 2),
              "ساڑھے": Fraction(1, 2), "sawa": Fraction(1, 4), "سوا": Fraction(1, 4),
              "paune": Fraction(-1, 4), "pone": Fraction(-1, 4), "پونے": Fraction(-1, 4)}
_MULT = {"sau": 100, "so": 100, "sao": 100, "hundred": 100, "سو": 100,
         "hazaar": 1000, "hazar": 1000, "hajar": 1000, "thousand": 1000, "ہزار": 1000, "k": 1000,
         "lakh": 100_000, "lac": 100_000, "لاکھ": 100_000}

for _d in (_UNITS, _FRACTIONS, _MODIFIERS, _MULT):
    for _k in list(_d):
        _d[_fold(_k)] = _d[_k]
        _d[_fold(_k).replace("ھ", "ہ")] = _d[_k]  # چھ typed with an Arabic ه → چہ

_STANDALONE = {"sau", "hazaar", "hazar", "lakh", "سو", "ہزار", "لاکھ"}  # "sau rupay" = 100
_URDU_DIGITS = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")
_TOKEN = re.compile(r"\d+(?:[.,]\d+)*|[^\W\d_]+", re.UNICODE)


def _num(tok: str) -> Fraction | None:
    t = tok.replace(",", "")
    try:
        return Fraction(t)
    except ValueError:
        return None


def extract_numbers(text: str) -> list[int]:
    """Return every whole-rupee amount stated in `text`, in order."""
    text = _fold(text).translate(_URDU_DIGITS).lower()  # هزار → ہزار, ۵ → 5
    # "1.2k" / "2k" → keep the k as its own token
    text = re.sub(r"(\d)\s*k\b", r"\1 k", text)
    tokens = _TOKEN.findall(text)
    out: list[int] = []
    total = Fraction(0)
    current: Fraction | None = None
    pending_mod: Fraction | None = None
    in_phrase = False
    from_word = False  # current came from a number word (so "bees paanch" can compose)
    after_hundred = False  # last token was "sau" (so "paanch sau pachaas" = 550)

    def flush():
        nonlocal total, current, in_phrase, pending_mod
        if in_phrase:
            value = total + (current or 0)
            if value > 0 and value.denominator == 1:
                out.append(int(value))
        total, current, in_phrase, pending_mod = Fraction(0), None, False, None

    for tok in tokens:
        was_hundred, after_hundred = after_hundred, False
        n = _num(tok)
        if n is not None:
            if in_phrase and current is not None:
                flush()
            current = n + (pending_mod or 0) if pending_mod else n
            pending_mod = None
            in_phrase = True
            from_word = False
        elif tok in _UNITS:
            v = Fraction(_UNITS[tok])
            composable = current is not None and (
                (from_word and 20 <= current < 100 and current % 10 == 0 and v < 10)
                or (was_hundred and v < 100))
            if in_phrase and current is not None and not composable:
                flush()
            if pending_mod:
                v += pending_mod
                pending_mod = None
            current = (current or 0) + v
            in_phrase = True
            from_word = True
        elif tok in _FRACTIONS:
            if in_phrase and current is not None:
                flush()
            current = _FRACTIONS[tok]
            in_phrase = True
        elif tok in _MODIFIERS:
            if in_phrase and current is not None:
                flush()
            pending_mod = _MODIFIERS[tok]
        elif tok in _MULT and (in_phrase or pending_mod or tok in _STANDALONE):
            m = _MULT[tok]
            base = current if current is not None else Fraction(1) + (pending_mod or 0)
            if pending_mod and current is None:
                pending_mod = None
            if m == 100:
                current = base * 100
                after_hundred = True
            else:
                total += base * m
                current = None
            in_phrase = True
            from_word = False
        else:
            flush()
    flush()
    return out


def format_rs(amount: int) -> str:
    return f"Rs {amount:,}"

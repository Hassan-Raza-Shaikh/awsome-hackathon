"""Customer matching (docs/05 §Customer matching rules).

The matcher never picks between ambiguous candidates and never creates customers.
"""
import re
import unicodedata
from dataclasses import dataclass, field

from rapidfuzz import fuzz

HONORIFICS = {"bhai", "sahab", "sahib", "sb", "saab", "ji", "baji", "uncle", "aunty", "auntie",
              "chacha", "bhaiya", "bhaijan", "baaji", "apa", "apaa", "mr", "mrs", "miss"}
VARIANTS = {
    "mohammad": "muhammad", "muhammed": "muhammad", "mohammed": "muhammad", "mohd": "muhammad",
    "m": "muhammad", "ahmad": "ahmed", "bilaal": "bilal", "usman": "usman", "osman": "usman",
    "fatimah": "fatima", "imraan": "imran", "nadiya": "nadia",
}
# Urdu-script names → Roman (enough for the demo customers and common names)
URDU_ROMAN = {
    "علی": "ali", "رضا": "raza", "خان": "khan", "احمد": "ahmed", "صدیقی": "siddiqui",
    "بلال": "bilal", "حسین": "hussain", "ثنا": "sana", "ثناء": "sana", "طارق": "tariq",
    "عمران": "imran", "شاہ": "shah", "محمد": "muhammad", "عثمان": "usman", "فاطمہ": "fatima",
    "نور": "noor", "کاشف": "kashif", "محمود": "mehmood", "نادیہ": "nadia", "اکرم": "akram",
    "حمزہ": "hamza", "اقبال": "iqbal", "روبینہ": "rubina", "بی بی": "bibi", "بھائی": "bhai",
    "باجی": "baji", "صاحب": "sahab", "جی": "ji",
}

FUZZY_THRESHOLD = 60  # rapidfuzz ratio 0..100 ~ trigram similarity 0.6


# Arabic-keyboard and speech-to-text spellings of the same Urdu letter → one canonical letter.
_FOLD = str.maketrans({
    "ه": "ہ", "ة": "ہ", "ۃ": "ہ", "ي": "ی", "ى": "ی", "ې": "ی", "ئ": "ی", "ك": "ک",
    "أ": "ا", "إ": "ا", "آ": "ا", "ٱ": "ا", "ؤ": "و", "ۓ": "ے",
    "۰": "0", "۱": "1", "۲": "2", "۳": "3", "۴": "4", "۵": "5", "۶": "6", "۷": "7", "۸": "8", "۹": "9",
    "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4", "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9",
})
_MARKS = re.compile(r"[\u064B-\u065F\u0670\u0640\u200c\u200d\u200e\u200f]")  # harakat, tatweel, zero-width
_URDU_WORD = re.compile(r"[\u0600-\u06FF]+")
# Sound classes: letters that sound alike in Urdu names share a class, so حمزا / ہمزہ / حمزه all agree.
_SOUND = str.maketrans({
    "ح": "h", "ہ": "h", "ث": "s", "س": "s", "ص": "s", "ذ": "z", "ز": "z", "ض": "z", "ظ": "z",
    "ت": "t", "ط": "t", "ٹ": "t", "ک": "k", "ق": "k", "ا": "", "ع": "", "ء": "", "و": "w", "ی": "y", "ے": "y",
})
# Letter-by-letter fallback for Urdu words not in URDU_ROMAN (fuzzy matching does the rest).
_TRANSLIT = {
    "ا": "a", "ب": "b", "پ": "p", "ت": "t", "ٹ": "t", "ث": "s", "ج": "j", "چ": "ch", "ح": "h",
    "خ": "kh", "د": "d", "ڈ": "d", "ذ": "z", "ر": "r", "ڑ": "r", "ز": "z", "ژ": "zh", "س": "s",
    "ش": "sh", "ص": "s", "ض": "z", "ط": "t", "ظ": "z", "ع": "a", "غ": "gh", "ف": "f", "ق": "q",
    "ک": "k", "گ": "g", "ل": "l", "م": "m", "ن": "n", "ں": "n", "و": "o", "ہ": "a", "ء": "",
    "ی": "i", "ے": "e",
}


def _fold(s: str) -> str:
    # NFKC turns Arabic presentation forms (ﮨﺰﺍﺭ) into plain letters; then one spelling per letter.
    return _MARKS.sub("", unicodedata.normalize("NFKC", s).translate(_FOLD))


def _skeleton(word: str) -> str:
    w = re.sub("[ہا]+$", "", word)  # a final ہ or ا is just the vowel "a" (حمزہ = حمزا)
    w = w.translate(_SOUND)
    return re.sub(r"(.)\1+", r"\1", w)


_ROMAN_BY_WORD = {_fold(k): v for k, v in URDU_ROMAN.items()}
_ROMAN_BY_WORD |= {k.replace("ھ", "ہ"): v for k, v in _ROMAN_BY_WORD.items() if "ھ" in k}  # بهائی
_ROMAN_BY_SKELETON: dict[str, str] = {}
for _k, _v in sorted(_ROMAN_BY_WORD.items(), key=lambda kv: -len(kv[0])):
    if " " not in _k:
        _ROMAN_BY_SKELETON.setdefault(_skeleton(_k), _v)


def transliterate(word: str) -> str:
    """Romanise one Urdu-script word: known name, else a sound-alike known name, else letter by letter."""
    w = _fold(word)
    if w in _ROMAN_BY_WORD:
        return _ROMAN_BY_WORD[w]
    sk = _skeleton(w)
    if len(sk) >= 2 and sk in _ROMAN_BY_SKELETON:
        return _ROMAN_BY_SKELETON[sk]
    out = "".join(_TRANSLIT.get(ch, "") for ch in w)
    return re.sub(r"(.)\1+", r"\1", out)


def normalize(name: str, *, keep_honorifics: bool = False) -> str:
    s = _fold(name.strip().lower())
    for ur, ro in _ROMAN_BY_WORD.items():
        if " " in ur:
            s = s.replace(ur, f" {ro} ")
    s = _URDU_WORD.sub(lambda m: f" {transliterate(m.group(0))} ", s)
    s = re.sub(r"[^\w\s]", " ", s)
    words = [VARIANTS.get(w, w) for w in s.split()]
    if not keep_honorifics:
        words = [w for w in words if w not in HONORIFICS]
    return " ".join(words)


@dataclass
class Candidate:
    id: str
    name: str
    phone: str | None
    aliases: list[str] = field(default_factory=list)
    balance: int = 0
    learned: set[str] = field(default_factory=set)  # aliases saved from the owner's own past choice

    @property
    def phone_last4(self) -> str:
        digits = re.sub(r"\D", "", self.phone or "")
        return digits[-4:] if digits else ""

    def as_candidate(self) -> dict:
        return {"id": self.id, "name": self.name, "phone_last4": self.phone_last4,
                "balance": self.balance}


# How sure each way of matching is. Only "high" matches are saved hands-free.
CONFIDENCE = {"alias": "high", "full_name": "high", "phone": "high", "learned": "high",
              "only_first_name": "high", "only_last_name": "high", "fuzzy": "low", "owner_choice": "high"}
METHOD_TEXT = {
    "alias": "“{said}” is saved as a nickname for {name}",
    "full_name": "Said the full name “{said}”",
    "phone": "Phone number ending {last4} picked {name}",
    "learned": "Last time you said “{said}” you chose {name}, so it remembered",
    "only_first_name": "{name} is the only customer called “{said}”",
    "only_last_name": "{name} is the only customer with the surname “{said}”",
    "fuzzy": "“{said}” sounds like {name} (approximate)",
}


def _considered(mention_norm: str, customers: list[Candidate], chosen_id: str | None = None) -> list[dict]:
    """Up to 4 nearest customers with a 0-100 name score, so the reason can show who else was close."""
    first = mention_norm.split()[0] if mention_norm else ""
    out = []
    for c in customers:
        n = normalize(c.name)
        score = max([fuzz.ratio(mention_norm, n), fuzz.ratio(first, n.split()[0] if n else ""),
                     *(fuzz.ratio(mention_norm, normalize(a)) for a in c.aliases)])
        if score >= 75 or c.id == chosen_id:
            out.append({"id": c.id, "name": c.name, "phone_last4": c.phone_last4, "score": int(score)})
    out.sort(key=lambda x: (x["id"] != chosen_id, -x["score"]))
    return out[:4]


def _matched(c: Candidate, warnings: list[str] | None = None, *, method: str = "full_name",
             said: str = "", ctx: tuple[str, list[Candidate]] | None = None) -> dict:
    why = {"method": method, "confidence": CONFIDENCE.get(method, "low"),
           "text": METHOD_TEXT.get(method, "").format(said=said, name=c.name, last4=c.phone_last4),
           "considered": _considered(ctx[0], ctx[1], c.id) if ctx else []}
    others = [x for x in why["considered"] if x["id"] != c.id]
    if others and method != "fuzzy":
        why["text"] += ". Also considered: " + ", ".join(x["name"] for x in others)
    return {"status": "MATCHED", "customer_id": c.id, "name": c.name, "warnings": warnings or [], "why": why}


def _ambiguous(cands: list[Candidate], said: str = "") -> dict:
    return {"status": "AMBIGUOUS", "candidates": [c.as_candidate() for c in cands], "warnings": [],
            "why": {"method": "ambiguous", "confidence": "none",
                    "text": f"“{said}” could be " + " or ".join(c.name for c in cands) + ". Please choose once; it will remember.",
                    "considered": [c.as_candidate() for c in cands]}}


def match(mention: str, customers: list[Candidate]) -> dict:
    m = normalize(mention or "")
    if not m:
        return {"status": "NOT_FOUND", "candidates": [], "warnings": [],
                "why": {"method": "not_found", "confidence": "none", "text": "No name was heard", "considered": []}}
    res = _match(mention, m, customers)
    if res["status"] == "NOT_FOUND":
        res["why"] = {"method": "not_found", "confidence": "none",
                      "text": f"No customer called “{mention}”", "considered": _considered(m, customers)}
    return res


def _match(mention: str, m: str, customers: list[Candidate]) -> dict:

    # A trailing phone suffix ("Ali 0101") narrows by last-4 digits.
    digits = re.findall(r"\d{4}", m)
    m_words = [w for w in m.split() if not w.isdigit()]
    m_name = " ".join(m_words)

    cx = (m, customers)
    full = {c.id: normalize(c.name) for c in customers}
    first_names: dict[str, int] = {}
    for n in full.values():
        if n:
            first_names[n.split()[0]] = first_names.get(n.split()[0], 0) + 1
    # Raw aliases keep honorifics but are romanised, so "علی بھائی" equals the alias "ali bhai".
    raw_alias = {c.id: {normalize(a, keep_honorifics=True) for a in c.aliases} for c in customers}
    # A normalised alias that is just a first name shared by several customers ("ali bhai" → "ali")
    # must not resolve "Ali" on its own; only the exact raw alias ("ali bhai") does.
    alias = {c.id: {a for a in (normalize(x) for x in c.aliases)
                    if a and not (" " not in a and first_names.get(a, 0) > 1)}
             for c in customers}

    def narrow(cands: list[Candidate]) -> list[Candidate]:
        if digits:
            hits = [c for c in cands if c.phone_last4 in digits]
            if hits:
                return hits
        return cands

    # 0. exact raw alias, honorific included ("ali bhai")
    raw = normalize(mention or "", keep_honorifics=True)
    raw_hits = [c for c in customers if raw and raw in raw_alias[c.id]]
    if len(raw_hits) == 1:
        learned = raw in {normalize(x, keep_honorifics=True) for x in raw_hits[0].learned}
        return _matched(raw_hits[0], method="learned" if learned else "alias", said=mention, ctx=cx)

    # 1. exact full name or alias
    exact = [c for c in customers if m_name and (full[c.id] == m_name or m_name in alias[c.id])]
    exact = narrow(exact)
    if len(exact) == 1:
        how = "phone" if digits else ("full_name" if full[exact[0].id] == m_name else "alias")
        return _matched(exact[0], method=how, said=mention, ctx=cx)

    # 2/3. first-name match
    first = m_words[0] if m_words else ""
    if len(m_words) == 1 or exact:
        by_first = [c for c in customers if full[c.id].split()[:1] == [first]
                    or any(a.split()[:1] == [first] for a in alias[c.id] if a)]
        by_first = narrow(by_first) if not exact else narrow(exact)
        if len(by_first) == 1:
            how = "phone" if digits and first_names.get(first, 0) > 1 else "only_first_name"
            return _matched(by_first[0], method=how, said=mention, ctx=cx)
        if len(by_first) > 1:
            return _ambiguous(by_first, mention)
    elif digits:
        hits = narrow([c for c in customers if full[c.id].split()[:1] == [first]])
        if len(hits) == 1:
            return _matched(hits[0], method="phone", said=mention, ctx=cx)

    # Only a surname was said ("Iqbal sahab") and exactly one customer has it.
    if len(m_words) == 1 and not first_names.get(first):
        by_last = [c for c in customers if len(full[c.id].split()) > 1 and full[c.id].split()[-1] == first]
        if len(by_last) == 1:
            return _matched(by_last[0], method="only_last_name", said=mention, ctx=cx)
        if len(by_last) > 1:
            return _ambiguous(by_last, mention)

    # Several customers share this first name and nothing above narrowed it → never guess.
    if first_names.get(first, 0) > 1:
        return _ambiguous(narrow([c for c in customers if full[c.id].split()[:1] == [first]]), mention)

    # Mention like "Ali dukaan wale": a known first name plus extra words → candidates by first name
    if len(m_words) > 1:
        by_first = [c for c in customers if full[c.id].split()[:1] == [first]]
        if len(by_first) == 1 and not any(full[c.id] == m_name for c in customers):
            # extra words are not part of the name; still one person with that first name
            sims = fuzz.token_set_ratio(m_name, full[by_first[0].id])
            if sims >= FUZZY_THRESHOLD:
                return _matched(by_first[0], ["FUZZY_MATCH"], method="fuzzy", said=mention, ctx=cx)

    # 4/5. fuzzy
    scored = []
    for c in customers:
        names = [full[c.id], *alias[c.id]]
        score = max(fuzz.ratio(m_name, n) for n in names if n)
        if len(m_words) == 1:
            score = max(score, max(fuzz.ratio(m_name, n.split()[0]) for n in names if n))
        if score >= FUZZY_THRESHOLD:
            scored.append((score, c))
    if len(scored) == 1:
        return _matched(scored[0][1], ["FUZZY_MATCH"], method="fuzzy", said=mention, ctx=cx)
    if len(scored) > 1:
        scored.sort(key=lambda x: -x[0])
        if scored[0][0] >= 90 and scored[0][0] - scored[1][0] >= 15:
            return _matched(scored[0][1], ["FUZZY_MATCH"], method="fuzzy", said=mention, ctx=cx)
        return _ambiguous([c for _, c in scored], mention)

    return {"status": "NOT_FOUND", "candidates": [], "warnings": []}

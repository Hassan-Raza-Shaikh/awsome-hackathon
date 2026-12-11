"""Customer matching (docs/05 §Customer matching rules).

The matcher never picks between ambiguous candidates and never creates customers.
"""
import re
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


def normalize(name: str) -> str:
    s = name.strip().lower()
    for ur, ro in URDU_ROMAN.items():
        s = s.replace(ur, f" {ro} ")
    s = re.sub(r"[^\w\s]", " ", s)
    words = [VARIANTS.get(w, w) for w in s.split()]
    words = [w for w in words if w not in HONORIFICS]
    return " ".join(words)


@dataclass
class Candidate:
    id: str
    name: str
    phone: str | None
    aliases: list[str] = field(default_factory=list)
    balance: int = 0

    @property
    def phone_last4(self) -> str:
        digits = re.sub(r"\D", "", self.phone or "")
        return digits[-4:] if digits else ""

    def as_candidate(self) -> dict:
        return {"id": self.id, "name": self.name, "phone_last4": self.phone_last4,
                "balance": self.balance}


def _matched(c: Candidate, warnings: list[str] | None = None) -> dict:
    return {"status": "MATCHED", "customer_id": c.id, "name": c.name, "warnings": warnings or []}


def _ambiguous(cands: list[Candidate]) -> dict:
    return {"status": "AMBIGUOUS", "candidates": [c.as_candidate() for c in cands], "warnings": []}


def match(mention: str, customers: list[Candidate]) -> dict:
    m = normalize(mention or "")
    if not m:
        return {"status": "NOT_FOUND", "candidates": [], "warnings": []}

    # A trailing phone suffix ("Ali 0101") narrows by last-4 digits.
    digits = re.findall(r"\d{4}", m)
    m_words = [w for w in m.split() if not w.isdigit()]
    m_name = " ".join(m_words)

    full = {c.id: normalize(c.name) for c in customers}
    first_names: dict[str, int] = {}
    for n in full.values():
        if n:
            first_names[n.split()[0]] = first_names.get(n.split()[0], 0) + 1
    raw_alias = {c.id: {a.strip().lower() for a in c.aliases} for c in customers}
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
    raw = re.sub(r"\s+", " ", (mention or "").strip().lower())
    raw_hits = [c for c in customers if raw in raw_alias[c.id]]
    if len(raw_hits) == 1:
        return _matched(raw_hits[0])

    # 1. exact full name or alias
    exact = [c for c in customers if m_name and (full[c.id] == m_name or m_name in alias[c.id])]
    exact = narrow(exact)
    if len(exact) == 1:
        return _matched(exact[0])

    # 2/3. first-name match
    first = m_words[0] if m_words else ""
    if len(m_words) == 1 or exact:
        by_first = [c for c in customers if full[c.id].split()[:1] == [first]
                    or any(a.split()[:1] == [first] for a in alias[c.id] if a)]
        by_first = narrow(by_first) if not exact else narrow(exact)
        if len(by_first) == 1:
            return _matched(by_first[0])
        if len(by_first) > 1:
            return _ambiguous(by_first)
    elif digits:
        hits = narrow([c for c in customers if full[c.id].split()[:1] == [first]])
        if len(hits) == 1:
            return _matched(hits[0])

    # Several customers share this first name and nothing above narrowed it → never guess.
    if first_names.get(first, 0) > 1:
        return _ambiguous(narrow([c for c in customers if full[c.id].split()[:1] == [first]]))

    # Mention like "Ali dukaan wale": a known first name plus extra words → candidates by first name
    if len(m_words) > 1:
        by_first = [c for c in customers if full[c.id].split()[:1] == [first]]
        if len(by_first) == 1 and not any(full[c.id] == m_name for c in customers):
            # extra words are not part of the name; still one person with that first name
            sims = fuzz.token_set_ratio(m_name, full[by_first[0].id])
            if sims >= FUZZY_THRESHOLD:
                return _matched(by_first[0], ["FUZZY_MATCH"])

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
        return _matched(scored[0][1], ["FUZZY_MATCH"])
    if len(scored) > 1:
        scored.sort(key=lambda x: -x[0])
        if scored[0][0] >= 90 and scored[0][0] - scored[1][0] >= 15:
            return _matched(scored[0][1], ["FUZZY_MATCH"])
        return _ambiguous([c for _, c in scored])

    return {"status": "NOT_FOUND", "candidates": [], "warnings": []}

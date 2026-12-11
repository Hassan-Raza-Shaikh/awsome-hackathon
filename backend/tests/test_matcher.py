import pytest

from app.services.matcher import Candidate, match, normalize

CUSTS = [
    Candidate("ar", "Ali Raza", "0300-0000101", ["ali bhai"]),
    Candidate("ak", "Ali Khan", "0300-0000102", []),
    Candidate("ah", "Ahmed Siddiqui", "0300-0000103", ["ahmed"]),
    Candidate("bh", "Bilal Hussain", "0300-0000104", ["bilal"]),
    Candidate("st", "Sana Tariq", "0300-0000105", ["sana", "sana baji"]),
    Candidate("is", "Imran Shah", "0300-0000106", ["imran"]),
    Candidate("mu", "Muhammad Usman", "0300-0000107", ["usman"]),
]


def test_normalize_strips_honorifics_and_variants():
    assert normalize("  Sana Baji ") == "sana"
    assert normalize("Mohammad Usman sahab") == "muhammad usman"
    assert normalize("Ahmad bhai") == "ahmed"


@pytest.mark.parametrize("mention,expected", [
    ("Ali Raza", "ar"), ("ali bhai", "ar"), ("Ahmed", "ah"), ("Ahmad", "ah"), ("Sana baji", "st"),
    ("Bilaal", "bh"), ("Ali 0101", "ar"), ("Mohammad Usman", "mu"), ("Usman", "mu"), ("علی رضا", "ar"),
    ("Imran", "is"),
])
def test_matched(mention, expected):
    r = match(mention, CUSTS)
    assert r["status"] == "MATCHED", r
    assert r["customer_id"] == expected


@pytest.mark.parametrize("mention", ["Ali", "ali", "Ali dukaan wale", "Ali sahab"])
def test_two_alis_are_ambiguous(mention):
    r = match(mention, CUSTS)
    assert r["status"] == "AMBIGUOUS"
    assert {c["id"] for c in r["candidates"]} == {"ar", "ak"}
    assert {c["phone_last4"] for c in r["candidates"]} == {"0101", "0102"}


def test_not_found_never_guesses():
    assert match("Zubair", CUSTS)["status"] == "NOT_FOUND"


def test_fuzzy_match_is_flagged():
    r = match("Bilaal Husain", CUSTS)
    assert r["status"] == "MATCHED" and r["customer_id"] == "bh"

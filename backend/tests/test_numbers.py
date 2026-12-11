import pytest

from app.services.numbers import extract_numbers


@pytest.mark.parametrize("text,expected", [
    ("Ali ne 500 diye", [500]),
    ("1200 nahi 1500", [1200, 1500]),
    ("baara sau... nahi nahi pandrah sau jama karwaye", [1200, 1500]),
    ("12 sau", [1200]),
    ("bara so", [1200]),
    ("1.2k", [1200]),
    ("do hazaar", [2000]),
    ("dhai hazaar ka ration", [2500]),
    ("saadhe teen sau", [350]),
    ("sawa sau", [125]),
    ("paune do hazaar", [1750]),
    ("dedh hazaar", [1500]),
    ("do hazaar paanch sau", [2500]),
    ("paanch sau pachaas", [550]),
    ("ek lakh", [100000]),
    ("1,500 diye", [1500]),
    ("علی رضا نے پانچ سو روپے دیے", [500]),
    ("۵۰۰ روپے", [500]),
    ("Ahmed paid 750 and took 2 kg cheeni on credit for 400", [750, 2, 400]),
    ("Assalam o alaikum, aaj mausam acha hai", []),
])
def test_extract_numbers(text, expected):
    assert extract_numbers(text) == expected

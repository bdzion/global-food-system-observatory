from gfso.connectors import worldbank


def test_optional_grade_and_origin_are_specific():
    headings=["Rice, Thai 25%", "Rice, Thai 5%  ", "Rice, Viet Nam 5%", "Soybeans"]
    got=worldbank.optional_prices(headings)
    assert {i:v["id"] for i,v in got.items()}=={1:"rice_price",3:"soybean_price"}


def test_duplicate_optional_benchmark_is_ambiguous():
    assert not worldbank.optional_prices(["Rice, Thai 5%", "Rice, Thai   5% "])

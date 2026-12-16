from gfso.connectors import worldbank


def test_optional_grade_and_origin_are_specific():
    headings=["Rice, Thai 25%", "Rice, Thai 5%  ", "Rice, Viet Nam 5%", "Soybeans"]
    got=worldbank.optional_prices(headings,["($/mt)"]*4)
    assert {i:v["id"] for i,v in got.items()}=={1:"rice_price",3:"soybean_price"}


def test_duplicate_optional_benchmark_is_ambiguous():
    assert not worldbank.optional_prices(["Rice, Thai 5%", "Rice, Thai   5% "],["($/mt)"]*2)


def test_optional_benchmarks_require_a_compatible_unit():
    assert not worldbank.optional_prices(["Rice, Thai 5%"],["($/kg)"])
    assert not worldbank.optional_prices(["Rice, Thai 5%"],[])
    assert not worldbank.optional_prices(["Rice, Thai 25%","Rice, Viet Namese 5%"],["($/mt)"]*2)

"""Deterministic fixture tests for the experimental Radon 19-feature extractor."""
import math

import pytest

from app.analysis.features import OFFLINE_FEATURE_ORDER, extract_function_features


def _assert_valid_entry(entry):
    assert entry["status"] == "ok"
    assert entry["reason"] is None
    feats = entry["features"]
    assert tuple(feats.keys()) == OFFLINE_FEATURE_ORDER
    assert all(isinstance(v, float) and math.isfinite(v) for v in feats.values())
    # Verify Radon line accounting identity
    assert feats["loc"] == (
        feats["scloc"] + feats["single_comments"] + feats["multi_comments"] + feats["blanks"]
    )
    # Verify Halstead identities
    assert feats["vocabulary"] == feats["h1"] + feats["h2"]
    assert feats["length"] == feats["n1"] + feats["n2"]
    assert feats["time"] == pytest.approx(feats["effort"] / 18.0)
    assert feats["bugs"] == pytest.approx(feats["volume"] / 3000.0)


def test_short_simple_function():
    entries = extract_function_features("def add(a, b):\n    return a + b\n")
    assert len(entries) == 1
    _assert_valid_entry(entries[0])
    assert entries[0]["features"]["loc"] == 2.0
    assert entries[0]["features"]["h1"] == 1.0
    assert entries[0]["features"]["h2"] == 2.0


def test_empty_pass_function_is_explicitly_unavailable():
    entries = extract_function_features("def noop():\n    pass\n")
    assert len(entries) == 1
    assert entries[0]["status"] == "unavailable"
    assert entries[0]["features"] is None
    assert "zero Halstead" in entries[0]["reason"]


def test_long_function():
    body = "".join(f"    v{i} = items[{i}] + {i}\n" for i in range(52))
    entries = extract_function_features(f"def long_fn(items):\n{body}    return v0 + v51\n")
    assert len(entries) == 1
    _assert_valid_entry(entries[0])
    assert entries[0]["features"]["loc"] == 54.0
    assert entries[0]["features"]["lloc"] == 54.0


def test_complex_nested_conditions():
    source = (
        "def branch(a, b, c):\n"
        "    if a > 0:\n"
        "        if b > 0:\n"
        "            if c > 0:\n"
        "                return a + b + c\n"
        "            return a + b\n"
        "        return a\n"
        "    return 0\n"
    )
    entries = extract_function_features(source)
    assert len(entries) == 1
    _assert_valid_entry(entries[0])
    assert entries[0]["features"]["loc"] == 8.0
    assert entries[0]["features"]["h1"] >= 2.0


def test_comments_docstrings_and_blank_lines():
    source = (
        "def documented(x):\n"
        '    """Line 1.\n'
        "    Line 2.\n"
        '    """\n'
        "\n"
        "    # standalone\n"
        "    y = x * 2  # inline\n"
        "\n"
        "    return y\n"
    )
    entries = extract_function_features(source)
    assert len(entries) == 1
    _assert_valid_entry(entries[0])
    feats = entries[0]["features"]
    assert feats["loc"] == 9.0
    assert feats["scloc"] == 3.0
    assert feats["comments"] == 2.0
    assert feats["single_comments"] == 1.0
    assert feats["multi_comments"] == 3.0
    assert feats["blanks"] == 2.0


def test_single_line_docstring_explains_comments_lt_single_comments():
    source = 'def f(x):\n    """One-line docstring."""\n    return x + 1\n'
    entries = extract_function_features(source)
    _assert_valid_entry(entries[0])
    assert entries[0]["features"]["comments"] == 0.0
    assert entries[0]["features"]["single_comments"] == 1.0


def test_loop_function():
    source = (
        "def total(nums):\n"
        "    acc = 0\n"
        "    for n in nums:\n"
        "        if n > 0:\n"
        "            acc += n\n"
        "    return acc\n"
    )
    entries = extract_function_features(source)
    assert len(entries) == 1
    _assert_valid_entry(entries[0])
    assert entries[0]["features"]["loc"] == 6.0


def test_decorated_function_span_differs_by_flag():
    source = '@d1\n@d2\ndef greet(name):\n    return "hi " + name\n'
    incl = extract_function_features(source, include_decorators=True)[0]
    excl = extract_function_features(source, include_decorators=False)[0]
    _assert_valid_entry(incl)
    _assert_valid_entry(excl)
    assert (incl["start_line"], incl["end_line"], incl["features"]["loc"]) == (1, 4, 4.0)
    assert (excl["start_line"], excl["end_line"], excl["features"]["loc"]) == (3, 4, 2.0)


def test_multiline_expression_distinguishes_loc_and_lloc():
    source = "def compute(a, b, c):\n    res = (\n        a + b\n        + c * 2\n    )\n    return res\n"
    entry = extract_function_features(source)[0]
    _assert_valid_entry(entry)
    assert entry["features"]["loc"] == 6.0
    assert entry["features"]["lloc"] == 3.0


def test_multiple_and_nested_functions():
    source = (
        "def outer(x):\n"
        "    def inner(y):\n"
        "        return y + 1\n"
        "    return inner(x) * 2\n"
        "\n"
        "def second(z):\n"
        "    return z - 3\n"
    )
    entries = extract_function_features(source)
    assert [e["name"] for e in entries] == ["outer", "outer.inner", "second"]
    for entry in entries:
        _assert_valid_entry(entry)


def test_invalid_syntax_and_empty_source():
    with pytest.raises(SyntaxError):
        extract_function_features("def broken(:\n    pass\n")
    with pytest.raises(ValueError, match="nonempty"):
        extract_function_features("   \n\t")

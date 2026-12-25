// Verbatim copies of repository samples under examples/static/
export const STATIC_EXAMPLES = [
  {
    id: 'redundant',
    filename: 'redundant.py',
    label: 'redundant.py',
    summary: 'Unused import, unused binding, boolean branch, list comprehension & unreachable raise',
    code: `import math


def has_positive(values):
    unused_label = "positive"
    if any([value > 0 for value in values]):
        return True
    else:
        return False


def stop():
    raise ValueError("stop")
    print("after raise")
`,
  },
  {
    id: 'complex',
    filename: 'complex.py',
    label: 'complex.py',
    summary: 'Single function exceeding cyclomatic complexity threshold (CC = 11)',
    code: `def stock_price(base, seasonal, member, local, fragile, rush, insured, bulky, rare, tax, fee):
    price = base
    if seasonal:
        price -= 2
    if member:
        price -= 1
    if local:
        price -= 3
    if fragile:
        price += 4
    if rush:
        price += 8
    if insured:
        price += 3
    if bulky:
        price += 4
    if rare:
        price += 7
    if tax:
        price += tax
    if fee:
        price += fee
    return price
`,
  },
  {
    id: 'clean',
    filename: 'clean.py',
    label: 'clean.py',
    summary: 'Minimal clean function (expected score 100)',
    code: `def area(width, height):
    return width * height
`,
  },
  {
    id: 'invalid',
    filename: 'invalid.py.txt',
    label: 'invalid.py.txt',
    summary: 'Missing colon syntax error (located PY-SYNTAX diagnostic)',
    code: `def area(width, height)
    return width * height
`,
  },
];

// Realistic refactoring pairs anchored on the repository's existing examples
export const COMPARE_EXAMPLES = [
  {
    id: 'cleanup-redundant',
    label: 'Clean up redundant.py',
    summary: 'Remove unused code, simplify boolean return, drop unreachable statement',
    beforeFilename: 'redundant.py',
    afterFilename: 'redundant_refactored.py',
    before: STATIC_EXAMPLES.find((e) => e.id === 'redundant').code,
    after: `def has_positive(values):
    return any(value > 0 for value in values)


def stop():
    raise ValueError("stop")
`,
  },
  {
    id: 'decompose-complex',
    label: 'Decompose complex.py',
    summary: 'Split pricing adjustments into cohesive helper functions to reduce CC',
    beforeFilename: 'complex.py',
    afterFilename: 'complex_refactored.py',
    before: STATIC_EXAMPLES.find((e) => e.id === 'complex').code,
    after: `def _discounts(seasonal, member, local):
    return (2 if seasonal else 0) + (1 if member else 0) + (3 if local else 0)


def _surcharges(fragile, rush, insured, bulky, rare):
    return (
        (4 if fragile else 0)
        + (8 if rush else 0)
        + (3 if insured else 0)
        + (4 if bulky else 0)
        + (7 if rare else 0)
    )


def stock_price(base, seasonal, member, local, fragile, rush, insured, bulky, rare, tax, fee):
    price = base - _discounts(seasonal, member, local)
    price += _surcharges(fragile, rush, insured, bulky, rare)
    return price + (tax or 0) + (fee or 0)
`,
  },
];

def stock_price(base, seasonal, member, local, fragile, rush, insured, bulky, rare, tax, fee):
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

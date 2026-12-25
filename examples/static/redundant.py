import math


def has_positive(values):
    unused_label = "positive"
    if any([value > 0 for value in values]):
        return True
    else:
        return False


def stop():
    raise ValueError("stop")
    print("after raise")

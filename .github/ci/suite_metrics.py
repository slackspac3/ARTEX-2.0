"""Extract a Go suite's final percentage without disclosing its raw fixture log."""
import re
import sys


def coverage(lines):
    value = None
    for line in lines:
        match = re.fullmatch(rb"coverage: ([0-9]{1,3}(?:\.[0-9]{1,2})?)% of statements(?: in .*)?",
                             line.rstrip(b"\r\n"))
        if match:
            value = match.group(1)
    if value is None or float(value) > 100:
        raise ValueError("Missing or invalid Go statement coverage")
    return "coverage: " + value.decode("ascii") + "% of statements"


if __name__ == "__main__":
    with open(sys.argv[1], "rb") as stream:
        print(coverage(stream))

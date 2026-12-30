"""Run only in the isolated two-wheel CPython smoke test."""
from importlib.metadata import distributions

import orjson
import meteorjson

assert all(d.name.lower() != "orjson" for d in distributions())
assert orjson is meteorjson
record = {"status": "checked", "values": [42, None, "é"]}
assert orjson.loads(orjson.dumps(record)) == record
print("PASS JSON parser compatibility, UTF-8 round trip and distribution identity")

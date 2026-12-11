"""Give the test-only DLL an ordinal forwarder unsupported by MSVC's .def syntax."""

from pathlib import Path
import sys

fixture_path = Path(sys.argv[1])
fixture_bytes = fixture_path.read_bytes()
original_forwarder = b"WS2_32.htons\0"
ordinal_forwarder = b"WS2_32.#9\0"
assert fixture_bytes.count(original_forwarder) == 1, "Expected one test forwarder"
fixture_path.write_bytes(
    fixture_bytes.replace(
        original_forwarder, ordinal_forwarder.ljust(len(original_forwarder), b"\0")
    )
)

"""Embed the bundled Lua source; never executes it during the build."""
from pathlib import Path
import sys

source, output = map(Path, sys.argv[1:3])
data = source.read_bytes()
symbol = sys.argv[3] if len(sys.argv) > 3 else "catfood_bootstrap"
if not symbol.isidentifier():
    raise SystemExit("Invalid C symbol")
output.write_text("static const unsigned char " + symbol + "[] = {\n" +
                  ",".join(str(value) for value in data) + "\n};\n", encoding="ascii")

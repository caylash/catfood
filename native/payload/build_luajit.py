"""Build the pinned upstream LuaJIT sources with MSVC, outside the vendor tree."""
from pathlib import Path
import shutil
import subprocess
import sys

source, output, visual_studio = (Path(value).resolve() for value in sys.argv[1:4])
if source == output or source in output.parents:
    raise SystemExit("LuaJIT build directory must be outside its source tree")
environment = visual_studio / "VC/Auxiliary/Build/vcvars64.bat"
if not environment.is_file():
    raise SystemExit(f"MSVC x64 environment not found: {environment}")
shutil.copytree(source, output, dirs_exist_ok=True)
library = output / "src/lua51.lib"
library.unlink(missing_ok=True)
driver = output / "src/build_static.cmd"
driver.write_text(
    '@echo off\n'
    f'call "{environment}" >nul\n'
    'if errorlevel 1 exit /b 1\n'
    'set "CL=/MT"\n'
    'call msvcbuild.bat static\n'
    'if not exist lua51.lib exit /b 1\n'
    'exit /b 0\n', encoding="utf-8"
)
subprocess.run(["cmd.exe", "/d", "/c", str(driver)], cwd=driver.parent, check=True)
if not library.is_file():
    raise SystemExit("LuaJIT did not produce its static library")

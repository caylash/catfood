"""Locate the game's compile/test dependency; nothing from LWJGL is bundled in Catfood."""
import os
from pathlib import Path
import sys
import zipfile


def locate(kind):
    override = os.environ.get('CATFOOD_LWJGL_' + ('JAR' if kind == 'jar' else 'NATIVES'))
    if override and Path(override).exists():
        return Path(override).resolve()
    artifact = 'lwjgl' if kind == 'jar' else 'lwjgl-platform'
    filename = 'lwjgl-2.9.3.jar' if kind == 'jar' else 'lwjgl-platform-2.9.3-natives-windows.jar'
    for root in [Path.home()/'.gradle/caches', Path(__file__).resolve().parents[2]/'forge-api/.gradle-home/caches']:
        matches = list((root/'modules-2/files-2.1/org.lwjgl.lwjgl'/artifact/'2.9.3').glob('*/'+filename))
        if matches:
            return matches[0].resolve()
    raise SystemExit('LWJGL 2.9.3 is required: run Forge dependency setup or set CATFOOD_LWJGL_' + ('JAR' if kind == 'jar' else 'NATIVES'))


if __name__ == '__main__':
    if sys.argv[1] == 'jar':
        print(locate('jar'))
    else:
        target = Path(sys.argv[2]).resolve()
        target.mkdir(parents=True, exist_ok=True)
        source = locate('natives')
        if source.is_dir():
            print(source)
        else:
            with zipfile.ZipFile(source) as archive:
                for name in archive.namelist():
                    if name.endswith('64.dll'):
                        (target/Path(name).name).write_bytes(archive.read(name))
            print(target)

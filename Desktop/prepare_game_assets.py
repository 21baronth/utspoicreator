"""Prepare a browser-only preview cache from a locally installed game."""
import argparse
import gzip
import json
import os
import re
import sys
import tempfile
import winreg
from pathlib import Path

import build_catalog

PAK = Path("UnderTheSandREDUX/Content/Paks/UnderTheSandREDUX-WindowsNoEditor.pak")


def find_pak():
    roots = [Path(os.environ.get("ProgramFiles(x86)", r"C:\Program Files (x86)")) / "Steam"]
    try:
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, r"Software\Valve\Steam") as key:
            roots.insert(0, Path(winreg.QueryValueEx(key, "SteamPath")[0]))
    except OSError:
        pass
    libraries = list(roots)
    for root in roots:
        config = root / "steamapps" / "libraryfolders.vdf"
        if config.is_file():
            text = config.read_text(encoding="utf-8-sig", errors="replace")
            libraries.extend(Path(path.replace("\\\\", "\\")) for path in re.findall(r'"path"\s+"([^"]+)"', text))
    return next((candidate for library in dict.fromkeys(libraries)
                 if (candidate := library / "steamapps/common/UNDER the SAND" / PAK).is_file()), None)


def read_cache(folder, name, binding):
    prefix = "window." + binding + " = "
    text = (folder / name).read_text(encoding="utf-8-sig").strip()
    if not text.startswith(prefix) or not text.endswith(";"):
        raise ValueError("Unexpected cache format in " + name)
    return json.loads(text[len(prefix):-1])


def prepare(pak, output):
    print("Reading", pak, flush=True)
    with tempfile.TemporaryDirectory(prefix="uts-poi-") as temp:
        work = Path(temp)
        build_catalog.HERE = work
        build_catalog.path = pak
        import build_scene_meshes
        import build_stock_tiles
        print("Indexing assets…", flush=True)
        build_catalog.generate()
        print("Preparing 3D meshes and textures…", flush=True)
        build_scene_meshes.generate()
        print("Preparing stock tiles…", flush=True)
        build_stock_tiles.generate()
        data = {"version": 1}
        for name, binding in [
            ("catalog.js", "stockCatalog"), ("scene-meshes.js", "poiMeshes"),
            ("scene-materials.js", "poiMaterials"), ("stock-tiles.js", "stockTiles"),
            ("stock-pois.js", "stockPois"),
        ]:
            data[binding] = read_cache(work, name, binding)
        partial = output.with_suffix(output.suffix + ".partial")
        with gzip.open(partial, "wt", encoding="utf-8", compresslevel=3) as stream:
            json.dump(data, stream, separators=(",", ":"))
        partial.replace(output)
    print("\nCreated", output)
    print("In Baron's POI Creator - Under the Sand Edition, click Load game assets and choose this file.")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--game", type=Path, help="Game folder or stock PAK file")
    parser.add_argument("--output", type=Path, help="Destination for the .uts-assets file")
    args = parser.parse_args()
    interactive = not sys.argv[1:]
    try:
        pak = args.game or find_pak()
        if not pak and interactive:
            value = input("Steam install not found. Paste the game folder or stock PAK path: ").strip().strip('"')
            if value:
                pak = Path(value)
        if pak and pak.is_dir():
            pak = pak / PAK
        if not pak or not pak.is_file():
            raise FileNotFoundError("UNDER the SAND stock PAK was not found.")
        home = Path(sys.executable if getattr(sys, "frozen", False) else __file__).resolve().parent
        prepare(pak, args.output or home / "UnderTheSand.uts-assets")
        return 0
    except Exception as err:
        print("Could not prepare game assets:", err, file=sys.stderr)
        return 1
    finally:
        if interactive:
            input("Press Enter to close.")


if __name__ == "__main__":
    raise SystemExit(main())

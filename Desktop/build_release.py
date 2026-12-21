"""Build the Windows release ZIP from allowlisted editor source files."""
import re
import shutil
import subprocess
import sys
import tempfile
from importlib.metadata import PackageNotFoundError, distribution
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

DESKTOP = Path(__file__).resolve().parent
ROOT = DESKTOP.parent
VERSION = re.search(r'^VERSION = "([^"]+)"', (DESKTOP / "poi_desktop.py").read_text(encoding="utf-8-sig"), re.M)[1]
EDITOR_FILES = (
    "prefabs.js", "prefab-panel.js", "world-atlas.js", "construction.js", "construction-panel.js",
    "index.html", "style.css", "asset-categories.js", "project.js", "nature-assets.js",
    "stock-tile-view.js", "roads.js", "viewport3d.js", "poi-interiors.js", "interior-designer.js", "poi-generator.js",
    "sculpt.js", "terrain.js", "infrastructure.js", "edit-tools.js", "editor.js", "workshop.js", "handles.js",
    "export-plan.js", "export-workflow.js", "save-route.js", "save-workflow.js", "area-export.js", "architect.js", "grading.js",
    "asset-browser.js", "drafting.js", "spawners.js", "spawn-inspector.js", "access.js", "access-report.js", "access-panel.js", "access-replay.js",
)
DESKTOP_FILES = (
    "poi_desktop.py", "playable_pak.py", "PakKit.py", "cooked_properties.py",
    "prepare_game_assets.py", "stock_reader.py", "BadgerGeometry.py", "build_catalog.py",
    "build_previews.py", "build_scene_meshes.py", "build_stock_tiles.py", "stock_materials.py",
    "save_pois.py", "save_loot.py", "save_objects.py", "inspection.py", "drive_test.py", "test_scene.py", "road_export.py",
)
LICENSE_PACKAGES = ("bottle", "cffi", "clr-loader", "cryptography", "Pillow", "pycparser",
                    "PyInstaller", "pythonnet", "pywebview", "typing-extensions")


def add_licenses(archive):
    archive.write(Path(sys.base_prefix) / "LICENSE.txt", "Licenses/Python.txt")
    for package in LICENSE_PACKAGES:
        try:
            metadata = distribution(package)
        except PackageNotFoundError:
            continue
        for file in metadata.metadata.get_all("License-File", []):
            paths = (entry for entry in metadata.files if entry.as_posix().endswith(f"/{file}"))
            path = next(paths, None)
            if path is not None:
                archive.write(metadata.locate_file(path), f"Licenses/{package}/{Path(file).name}")


def build():
    subprocess.run([sys.executable, str(DESKTOP / "version.py"), "check"], check=True)
    release = ROOT / "Releases"
    release.mkdir(exist_ok=True)
    name = "Baron's POI Creator - Under the Sand Edition"
    with tempfile.TemporaryDirectory(prefix="poi-release-") as tmp:
        stage = Path(tmp)
        editor = stage / "editor"
        editor.mkdir()
        for filename in EDITOR_FILES:
            shutil.copyfile(ROOT / filename, editor / filename)
        index = editor / "index.html"
        page = index.read_text(encoding="utf-8")
        if not re.search(r'class="app-version"[^>]*>v' + re.escape(VERSION) + r'</span>', page):
            raise ValueError("The editor header must display the current desktop release version.")
        page = page.replace('<template id="editor-scripts">\n', "")
        page = re.sub(r'</template>\n<script type="module" src="web/app\.js(?:\?[^"]*)?"></script>\n', "", page, count=1)
        page = page.replace(f"style.css?rev={VERSION}", "style.css")
        index.write_text(page, encoding="utf-8")
        for filename in DESKTOP_FILES:
            shutil.copyfile(DESKTOP / filename, stage / filename)

        # The game cache is generated only on the recipient's PC.
        subprocess.run([
            sys.executable, "-m", "PyInstaller", "--noconfirm", "--onefile", "--windowed",
            # The editor's only Pillow output format is WebP.
            "--exclude-module", "PIL.AvifImagePlugin", "--exclude-module", "PIL.ImageCms",
            "--exclude-module", "PIL._imagingft",
            "--name", name, "--add-data", f"{editor};editor", "--distpath", str(stage / "out"),
            "--workpath", str(stage / "work"), "--specpath", str(stage), str(stage / "poi_desktop.py"),
        ], cwd=stage, check=True)
        output = release / f"Barons-POI-Creator-Under-the-Sand-Edition-{VERSION}-Windows-x64.zip"
        with ZipFile(output, "w", ZIP_DEFLATED) as archive:
            archive.write(stage / "out" / f"{name}.exe", f"{name}.exe")
            archive.write(DESKTOP / "README.txt", "README.txt")
            archive.write(ROOT / "MODDING_POLICY.md", "MODDING_POLICY.md")
            for name in ("Windmill Yard", "Roadside Diner", "Hillside Bend", "Diner Drive Test",
                         "Dusthaven Service Station", "Sundown Motor Lodge"):
                filename = f"examples/{name}.uts-poi.json"
                archive.write(ROOT / filename, filename)
            pack = "examples/Courtyard Sets.uts-prefabs.json"
            archive.write(ROOT / pack, pack)
            add_licenses(archive)
        print(f"Release: {output} ({output.stat().st_size / 1_000_000:.2f} MB)")


if __name__ == "__main__":
    build()

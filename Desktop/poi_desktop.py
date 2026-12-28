"""Windows launcher for the community build of Baron's POI Creator - Under the Sand Edition."""
import argparse
import hashlib
import json
import os
import shutil
import sys
import tempfile
from contextlib import redirect_stdout
from pathlib import Path
from threading import Lock

from prepare_game_assets import PAK, find_pak
from inspection import Inspection

VERSION = "0.25.0"
ASSET_CACHE_VERSION = "0.12.0"
DATA_FILES = ("catalog.js", "asset-previews.js", "asset-previews.webp", "scene-meshes.js",
              "scene-materials.js", "stock-tiles.js", "stock-pois.js")


def game_save_directory():
    """Start in the current Windows profile, never in a temporary test profile."""
    local = os.environ.get("LOCALAPPDATA")
    base = Path(local) if local else Path.home() / "AppData" / "Local"
    saved = base / "UnderTheSandREDUX" / "Saved"
    for folder in (saved / "SaveGames", saved):
        if folder.is_dir():
            return str(folder)
    return ""


def prepare_editor(pak, data_dir, progress=lambda message: print(message, flush=True)):
    import build_catalog

    stat = pak.stat()
    identity = f"{ASSET_CACHE_VERSION}|{pak.resolve()}|{stat.st_size}|{stat.st_mtime_ns}"
    fingerprint = hashlib.sha256(identity.encode("utf-8")).hexdigest()[:16]
    cache = data_dir / "cache"
    cache.mkdir(parents=True, exist_ok=True)
    result = cache / fingerprint
    entry = result / "index.html"
    files = Path(__file__).resolve().parent / "editor"
    if entry.is_file() and all((result / name).is_file() for name in DATA_FILES):
        with tempfile.TemporaryDirectory(prefix="refresh-", dir=cache) as staging:
            for file in files.iterdir():
                target = result / file.name
                if target.is_file() and target.read_bytes() == file.read_bytes():
                    continue
                replacement = Path(staging) / file.name
                shutil.copyfile(file, replacement)
                os.replace(replacement, target)
        return entry

    log = data_dir / "setup.log"
    with tempfile.TemporaryDirectory(prefix="prepare-", dir=cache) as temp:
        work = Path(temp) / "editor"
        work.mkdir()
        build_catalog.HERE = work
        build_catalog.path = pak
        import build_previews
        import build_scene_meshes
        import build_stock_tiles
        # Save helpers may already have imported these modules before setup.
        for builder in (build_previews, build_scene_meshes, build_stock_tiles):
            builder.HERE = work
            builder.path = pak

        with log.open("w", encoding="utf-8") as report:
            report.write(f"Baron's POI Creator - Under the Sand Edition {VERSION}\nStock game archive: {pak}\n")
            for stage, run in (
                ("Indexing stock assets", build_catalog.generate),
                ("Preparing 3D meshes and textures", build_scene_meshes.generate),
                ("Preparing stock tiles and POIs", build_stock_tiles.generate),
                ("Rendering library thumbnails", build_previews.generate),
            ):
                progress(stage + "…")
                report.write(stage + "\n")
                report.flush()
                try:
                    with redirect_stdout(report):
                        run()
                except Exception:
                    import traceback
                    traceback.print_exc(file=report)
                    raise

        if not all((work / name).is_file() for name in DATA_FILES):
            raise RuntimeError("The editor cache is incomplete.")
        for file in files.iterdir():
            shutil.copyfile(file, work / file.name)
        try:
            work.rename(result)
        except FileExistsError:
            if not entry.is_file() or not all((result / name).is_file() for name in DATA_FILES):
                raise RuntimeError(f"An incomplete cache exists at {result}.")
    return entry


SETUP_PAGE = """<!doctype html>
<html lang="en"><meta charset="utf-8"><title>Baron's POI Creator - Under the Sand Edition</title>
<style>
body{margin:0;background:#202522;color:#ece9dc;font:16px "Segoe UI",sans-serif}
main{max-width:42rem;margin:12vh auto;padding:0 24px}
h1{font-size:34px;margin:0 0 10px} p{color:#d5d3c4;line-height:1.5;overflow-wrap:anywhere}
</style>
<main><h1>Baron's POI Creator - Under the Sand Edition</h1><p id="status" role="status">Locating UNDER the SAND…</p></main>
</html>"""


class DesktopApi:
    def __init__(self):
        self._window = None
        self._pak = None
        self._lock = Lock()
        self._save_pois = {}
        self._recent_pak = None
        self._recent_digest = None
        self._inspection = Inspection()
        self._inspection.version = VERSION

    def inspection_status(self):
        return self._inspection.status()

    def choose_test_save(self):
        import webview
        if not self._lock.acquire(blocking=False):
            return {"error": "A game file operation is already running."}
        try:
            if not self._pak:
                raise ValueError("Open the editor against the installed game first.")
            chosen = self._window.create_file_dialog(webview.FileDialog.OPEN, directory=game_save_directory(),
                                                      allow_multiple=False, file_types=("Game saves (*.sav)",))
            if not chosen:
                return {"cancelled": True}
            return self._inspection.load_save(self._pak, Path(chosen if isinstance(chosen, str) else chosen[0]))
        except (OSError, ValueError, KeyError, TypeError) as error:
            return {"error": str(error)}
        finally:
            self._lock.release()

    def test_in_game(self, project, options):
        if not self._lock.acquire(blocking=False):
            return {"error": "A game file operation is already running."}
        try:
            if not self._pak:
                raise ValueError("Open the editor against the installed game first.")
            return self._inspection.launch(self._pak, project, options)
        except (OSError, ValueError, KeyError, TypeError) as error:
            return {"error": str(error)}
        finally:
            self._lock.release()

    @staticmethod
    def _pak_identity(path):
        stat = path.stat()
        return stat.st_dev, stat.st_ino, stat.st_size, stat.st_mtime_ns

    def export_playable_pak(self, projects, options, check=False):
        import webview
        from playable_pak import OUTPUT, build_playable_pak

        if not self._lock.acquire(blocking=False):
            return {"error": "A playable PAK export is already running."}
        try:
            if not self._pak:
                return {"error": "Open the editor against your installed game first."}
            path = None
            if not check:
                destination = self._window.create_file_dialog(webview.FileDialog.SAVE, save_filename=OUTPUT,
                                                               file_types=("Unreal PAK (*.pak)",))
                if not destination:
                    return {"cancelled": True}
                path = Path(destination if isinstance(destination, str) else destination[0])
                if path.resolve() == (self._pak.parent / OUTPUT).resolve():
                    raise ValueError("Save the PAK outside the game folder, then copy it in with the game closed.")
            result = build_playable_pak(self._pak, projects, path,
                                        omit_unsupported=options.get("omitUnsupported") is True,
                                        preserve_slots=options.get("preserveSlots") is True,
                                        expected_sha256=options.get("expectedSha256") if not check else None)
            if "path" in result:
                self._recent_pak = path
                self._recent_digest = result["sha256"]
            return result
        except (OSError, ValueError, KeyError, TypeError) as error:
            return {"error": str(error)}
        finally:
            self._lock.release()

    def open_export_folder(self):
        if not self._recent_pak or not self._recent_pak.is_file():
            return {"error": "The last exported file is no longer available."}
        try:
            os.startfile(self._recent_pak.parent)
            return {}
        except OSError as error:
            return {"error": str(error)}

    def save_workflow(self, action, payload):
        import webview
        from save_pois import inspect_world, inspect_with_pak, prepare_playtest
        from save_loot import prepare_save

        if not self._lock.acquire(blocking=False):
            return {"error": "A game file operation is already running."}
        try:
            if action in ("choose-save", "choose-pak"):
                kind = action.removeprefix("choose-")
                file_type = "Game saves (*.sav)" if kind == "save" else "Unreal PAK (*.pak)"
                chosen = self._window.create_file_dialog(webview.FileDialog.OPEN, file_types=(file_type,),
                                                          directory=game_save_directory() if kind == "save" else "")
                if not chosen:
                    return {"cancelled": True}
                path = Path(chosen if isinstance(chosen, str) else chosen[0])
                self._save_pois.pop("test", None)
                self._save_pois[kind] = path
                return {"name": path.name}
            if action == "use-export":
                if not self._recent_pak:
                    raise ValueError("Export a PAK first.")
                self._save_pois["pak"] = self._recent_pak
                self._save_pois.pop("test", None)
                return {"name": self._recent_pak.name}
            if action in ("inspect-save", "inspect-world"):
                self._save_pois.pop("test", None)
                source = self._save_pois["save"]
                if source.stat().st_size > 64 * 1024 * 1024:
                    raise ValueError("The selected save is too large.")
                data = source.read_bytes()
                if action == "inspect-world":
                    return {"atlas": inspect_world(data, self._pak)}
                pak = self._save_pois["pak"]
                before = self._pak_identity(pak)
                result = inspect_with_pak(data, self._pak, pak)
                if before != self._pak_identity(pak):
                    raise ValueError("The PAK changed while reading it. Choose the file again.")
                self._save_pois.update(data=data, maps=[row["slot"] for row in result["maps"]],
                                       inspected_pak=pak, pak_stat=before)
                return result
            if action in ("prepare-test", "launch-test", "bundle"):
                source = self._save_pois["save"]
                data = self._save_pois["data"]
                pak = self._save_pois["pak"]
                before = self._save_pois["pak_stat"]

                def validate():
                    if (pak != self._save_pois["inspected_pak"] or self._pak_identity(pak) != before
                            or source.stat().st_size != len(data) or source.read_bytes() != data):
                        raise ValueError("The save or PAK changed. Choose the files again and prepare a new test.")

                validate()
                can_launch = pak == self._recent_pak and bool(self._recent_digest)
                if action == "prepare-test":
                    self._save_pois.pop("test", None)
                    test = prepare_playtest(data, self._pak, pak, source.name, pak.name,
                                            payload["place"], payload["assignments"],
                                            on_foot=payload.get("onFoot") is True)
                    validate()
                    self._save_pois["test"] = test
                    return {**test.summary, "canLaunch": can_launch, "card": test.card}
                test = self._save_pois.get("test")
                if not test:
                    raise ValueError("Prepare a test checkpoint first.")
                if action == "launch-test":
                    if not can_launch:
                        raise ValueError("Use the last verified export to launch a temporary test.")
                    return self._inspection.launch_checkpoint(self._pak, pak, self._recent_digest, test.data)
                destination = self._window.create_file_dialog(webview.FileDialog.SAVE,
                    save_filename=source.stem + ".playtest.zip", file_types=("Playtest bundles (*.zip)",))
                if not destination:
                    return {"cancelled": True}
                output = Path(destination if isinstance(destination, str) else destination[0])
                if output.suffix.casefold() != ".zip" or output.exists():
                    raise ValueError("Choose a new filename with a .zip extension.")
                validate()
                with tempfile.TemporaryDirectory(prefix="poi-playtest-", dir=output.parent) as staging:
                    temporary = Path(staging) / output.name
                    test.write(temporary, pak)
                    validate()
                    temporary.rename(output)
                return {**test.summary, "path": str(output)}
            if action == "edit-save":
                source = self._save_pois["save"]
                data = self._save_pois["data"]
                if source.read_bytes() != data:
                    raise ValueError("The source save changed. Select it again to refresh its assignments.")
                pak = self._save_pois["pak"]
                if pak != self._save_pois["inspected_pak"] or self._pak_identity(pak) != self._save_pois["pak_stat"]:
                    raise ValueError("The PAK changed. Select it again to refresh the loot.")
                objects = {}
                edited, added = prepare_save(data, self._pak, pak, payload["assignments"],
                                             self._save_pois["maps"], report=objects)
                destination = self._window.create_file_dialog(webview.FileDialog.SAVE,
                    save_filename=source.stem + ".edited.sav", file_types=("Game saves (*.sav)",))
                if not destination:
                    return {"cancelled": True}
                output = Path(destination if isinstance(destination, str) else destination[0])
                if output.suffix.casefold() != ".sav":
                    raise ValueError("Save the edited copy with a .sav extension.")
                if output.exists():
                    raise ValueError("Choose a new filename for the edited copy.")
                if source.read_bytes() != data or self._pak_identity(pak) != self._save_pois["pak_stat"]:
                    raise ValueError("The save or PAK changed. Choose both files again.")
                with output.open("xb") as stream:
                    stream.write(edited)
                return {"path": str(output), "lootAdded": added, "objectsAdded": objects}
            raise ValueError("Unknown save operation.")
        except (OSError, ValueError, KeyError, TypeError) as error:
            return {"error": str(error)}
        finally:
            self._lock.release()


def start_window(pak, data_dir):
    import webview

    webview.settings["ALLOW_DOWNLOADS"] = True
    webview.settings["ALLOW_FILE_URLS"] = True
    webview.settings["OPEN_EXTERNAL_LINKS_IN_BROWSER"] = False
    api = DesktopApi()
    window = webview.create_window("Baron's POI Creator - Under the Sand Edition", html=SETUP_PAGE, js_api=api,
                                   width=1450, height=900, min_size=(720, 600))
    api._window = window

    def setup():
        selected = pak
        def status(message):
            window.evaluate_js("document.getElementById('status').textContent=" + json.dumps(message))
        try:
            if window.gui.renderer != "edgechromium":
                status("Install the Microsoft WebView2 Runtime, then reopen Baron's POI Creator - Under the Sand Edition.")
                return
            if not selected:
                status("Choose the UNDER the SAND stock PAK.")
                chosen = window.create_file_dialog(webview.FileDialog.OPEN, allow_multiple=False,
                                                   file_types=("Game archive (*.pak)",))
                if not chosen:
                    status("Setup cancelled. Close the window to exit.")
                    return
                selected = Path(chosen[0])
            if selected.is_dir():
                selected = selected / PAK
            if not selected.is_file():
                raise FileNotFoundError("UNDER the SAND stock PAK was not found.")
            entry = prepare_editor(selected, data_dir, status)
            api._pak = selected
            window.load_url(entry.as_uri())
        except Exception as error:
            status(f"Could not open Baron's POI Creator - Under the Sand Edition. {error} Setup log: {data_dir / 'setup.log'}")

    webview.start(setup, gui="edgechromium", private_mode=False,
                  storage_path=str(data_dir / "WebView"))


def main():
    parser = argparse.ArgumentParser(description="Baron's POI Creator - Under the Sand Edition")
    parser.add_argument("--game", type=Path, help="Path to the game folder or stock PAK")
    parser.add_argument("--prepare-only", action="store_true", help="Build the editor files and print their location")
    args = parser.parse_args()
    data_dir = Path(os.environ.get("LOCALAPPDATA", str(Path.home()))) / "UTS POI Creator"
    try:
        pak = args.game or find_pak()
        if args.prepare_only:
            if pak and pak.is_dir():
                pak = pak / PAK
            if not pak or not pak.is_file():
                raise FileNotFoundError("UNDER the SAND stock PAK was not found.")
            print(prepare_editor(pak, data_dir))
        else:
            start_window(pak, data_dir)
        return 0
    except Exception as error:
        if args.prepare_only:
            print(f"Could not prepare Baron's POI Creator - Under the Sand Edition: {error}", file=sys.stderr)
        else:
            import ctypes
            ctypes.windll.user32.MessageBoxW(
                None,f"Could not start Baron's POI Creator - Under the Sand Edition. {error}", "Baron's POI Creator - Under the Sand Edition", 0x10)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())

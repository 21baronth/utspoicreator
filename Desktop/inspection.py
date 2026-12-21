"""Run a single POI against a private, short-lived copy of the installed game."""
import hashlib
import os
import re
from datetime import datetime, timezone
from time import monotonic
from xml.etree import ElementTree
from pathlib import Path
import shutil
import subprocess
import tempfile
from threading import Event, Thread

from playable_pak import OUTPUT, build_playable_pak
from prepare_game_assets import PAK
from save_pois import inspect_save, rewrite_save
from drive_test import driving_checkpoint, existing_trailer, walking_checkpoint
from save_loot import seed_loot

BIN = Path("UnderTheSandREDUX/Binaries/Win64")
EXE = "UnderTheSandREDUX-Win64-Shipping.exe"
CONFIG = """[/Script/EngineSettings.GameMapsSettings]
GameDefaultMap=/Game/_MAPS/{map_name}
{mode}

[SystemSettings]
t.MaxFPS=60
"""


def stage_runtime(stock, root, checkpoint=None):
    stock = stock.resolve()
    if len(stock.parents) < 4 or stock.parents[3] / PAK != stock:
        raise ValueError("Open the stock PAK inside your UNDER the SAND installation to test in game.")
    game = stock.parents[3]
    binary = root / BIN
    binary.mkdir(parents=True)
    for name in (EXE, "OpenImageDenoise.dll", "tbb12.dll"):
        source = game / BIN / name
        if not source.is_file():
            raise ValueError(f"Missing game file {name}. Select the installed game's stock PAK.")
        shutil.copyfile(source, binary / name)
    for source in (game / "Engine/Binaries/ThirdParty").rglob("*.dll"):
        destination = root / source.relative_to(game)
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, destination)
    archive = root / PAK
    archive.parent.mkdir(parents=True, exist_ok=True)
    try:
        os.link(stock, archive)
    except OSError:
        # Cross-volume launches need a private copy of the stock archive.
        shutil.copyfile(stock, archive)
    profile = root / "Profile"
    config = profile / "Saved/Config/WindowsNoEditor"
    config.mkdir(parents=True)
    if checkpoint is None:
        settings = CONFIG.format(map_name="_PLACES/PLACE_23", mode="GlobalDefaultGameMode=/Script/Engine.GameModeBase")
    else:
        settings = CONFIG.format(map_name="MAP_Game", mode="")
        saves = profile / "Saved/SaveGames"
        saves.mkdir()
        (saves / "UTSR_SaveSlot_1.sav").write_bytes(checkpoint)
    (config / "Engine.ini").write_text(settings, encoding="utf-8")
    return [str(binary / EXE), f"-UserDir={profile}", "-windowed", "-ResX=1280", "-ResY=720",
            "-NoSplash", "-NoSteam", "-NoHMD", "-NoController"]


def record_game_exit(root, directory, code, mode, elapsed, version):
    """Keep a small local report before the isolated profile is removed."""
    saved = root / "Profile/Saved"
    reports = list((saved / "Crashes").glob("*/CrashContext.runtime-xml"))
    if not code and not reports:
        return None
    report = [
        f"POI Creator {version} · {mode}",
        datetime.now(timezone.utc).isoformat(timespec="seconds"),
        f"Exit code {code} (0x{code & 0xffffffff:08X}) after {elapsed:.1f} seconds",
        f"Unreal crash contexts found: {len(reports)}",
    ]
    pak = root / PAK.parent / OUTPUT
    if pak.is_file():
        with pak.open("rb") as stream:
            report.append("PAK SHA-256 " + hashlib.file_digest(stream, "sha256").hexdigest())
    if reports:
        # No raw call stack, command line, usernames, absolute paths, dumps or save data.
        try:
            with reports[-1].open("rb") as stream:
                xml = ElementTree.fromstring(stream.read(2_000_000))
            message = xml.findtext(".//ErrorMessage", "")
            for category in ("EXCEPTION_ACCESS_VIOLATION", "EXCEPTION_STACK_OVERFLOW", "Assertion failed",
                             "LowLevelFatalError", "Out of memory", "Fatal error"):
                if category.lower() in message.lower():
                    report.append(category)
                    break
            frames = xml.findtext(".//PCallStack", "")
            for module, offset in re.findall(r"(?im)^\s*([\w.\-]+)\s+0x[\da-f]+\s*\+\s*(0x[\da-f]+)", frames)[:24]:
                report.append(f"{module} + {offset}")
        except (OSError, ElementTree.ParseError, ValueError, LookupError):
            report.append("The crash context could not be read.")
    directory.mkdir(exist_ok=True, parents=True)
    output = directory / "last-failed-test.txt"
    output.write_text("\n".join(report)+"\n", encoding="utf-8")
    return str(output)


class Inspection:
    def __init__(self):
        self.process = None
        self.finished = Event()
        self.finished.set()
        self.report = None
        self.version = ""
        self.checkpoint = None
        self.roads = {}

    def load_save(self, stock, path):
        if path.stat().st_size > 64 * 1024 * 1024:
            raise ValueError("The selected save is too large.")
        data = path.read_bytes()
        slots = inspect_save(data, stock)
        if any(int(row["place"][-2:]) > 23 for row in slots):
            raise ValueError("This save uses multiple custom slots. Choose a stock test world or use the playtest ZIP.")
        roads = [row for row in slots if (row["anchor"] or {}).get("onFoot")]
        if not roads:
            raise ValueError("No road with a known approach in this save. Choose another test world.")
        roads.sort(key=lambda row: (row["place"] != "PLACE_23",
                                    bool(row["anchor"]["onFoot"].get("terrainEstimate"))))
        has_trailer = existing_trailer(data)
        self.roads = {r["slot"]: r for r in roads}
        self.checkpoint = data
        return {"name": path.name, "hasTrailer": has_trailer, "roads": [
            {"slot": r["slot"], "road": r["road"], "distance": r["anchor"]["onFoot"]["distance"],
             "place": r["place"], "anchor": r["anchor"], "driving": r["distance"]}
            for r in roads]}

    def status(self):
        code = self.process.poll() if self.process else 0
        return {"running": code is None or not self.finished.is_set(), "exitCode": code, "report": self.report}

    def launch(self, stock, project, options):
        if self.status()["running"]:
            raise ValueError("Close the previous inspection window with Alt+F4 before testing again.")
        checkpoint = None
        if options.get("survival") is True:
            slot = options.get("slot")
            if type(slot) is not int or slot not in self.roads:
                raise ValueError("Choose a test save and road first.")
            road = self.roads[slot]
            assigned = rewrite_save(self.checkpoint, [{"slot": slot, "place": "PLACE_23"}],
                                    ["PLACE_23"], allow_unchanged=True)
            if options.get("driving") is True:
                checkpoint = driving_checkpoint(assigned, stock, road, options, project)
            else:
                walking = project if options.get("walkingStart") is True or options.get("testStart") is not None else None
                checkpoint = walking_checkpoint(assigned, stock, road, walking, options.get("testStart"))
        session = tempfile.TemporaryDirectory(prefix="POI-Inspection-", ignore_cleanup_errors=True)
        try:
            root = Path(session.name)
            target = root / PAK.parent / OUTPUT
            target.parent.mkdir(parents=True)
            # A survival preview needs the ordinary world controller from the clean copy.
            if checkpoint is not None:
                command = stage_runtime(stock, root, checkpoint)
                stock = root / PAK
            result = build_playable_pak(stock, [project], target, preview=options if checkpoint is None else None,
                                        omit_unsupported=options.get("omitUnsupported") is True)
            result.pop("path", None)
            if not result["ready"]:
                session.cleanup()
                return result
            if checkpoint is None:
                command = stage_runtime(stock, root)
            else:
                result["objectsAdded"] = {}
                checkpoint, result["lootAdded"] = seed_loot(
                    checkpoint, stock, target, {slot}, preview=True, report=result["objectsAdded"])
                (root / "Profile/Saved/SaveGames/UTSR_SaveSlot_1.sav").write_bytes(checkpoint)
                result["road"] = road["road"]
                result["distance"] = road["anchor"]["onFoot"]["distance"]
                if options.get("testStart") is not None:
                    result["testStart"] = options["testStart"]
                    result["distance"] = 0
                if options.get("driving") is True:
                    result["vehicle"] = options["vehicle"]
                    if options.get("direction") in ("path", "path-end"):
                        result["distance"] = 0
                elif options.get("walkingStart") is True:
                    result["walkingStart"] = True
                    result["distance"] = 0
            self._start(session, command)
            return {**result, "running": True}
        except Exception:
            session.cleanup()
            raise

    def launch_checkpoint(self, stock, pak, digest, checkpoint):
        """Only mount a byte-for-byte copy of this session's own verified export."""
        if self.status()["running"]:
            raise ValueError("Close the previous test with Alt+F4 before launching another.")
        session = tempfile.TemporaryDirectory(prefix="POI-Checkpoint-", ignore_cleanup_errors=True)
        try:
            root = Path(session.name)
            target = root / PAK.parent / OUTPUT
            target.parent.mkdir(parents=True)
            shutil.copyfile(pak, target)
            with target.open("rb") as stream:
                if hashlib.file_digest(stream, "sha256").hexdigest() != digest:
                    raise ValueError("The exported PAK changed. Export it again before launching.")
            command = stage_runtime(stock, root, checkpoint)
            self._start(session, command)
            return {"running": True}
        except Exception:
            session.cleanup()
            raise

    def _start(self, session, command):
        root = Path(session.name)
        mode = "PAK and save" if root.name.startswith("POI-Checkpoint-") else (
            "F6 Survival" if (root / "Profile/Saved/SaveGames").is_dir() else "F6 camera")
        started = monotonic()
        process = subprocess.Popen(command, cwd=Path(session.name) / BIN, env=dict(os.environ, SteamAppId="1062960"),
                                   stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        self.finished.clear()
        self.report = None
        self.process = process

        def clean_on_exit():
            code = process.wait()
            try:
                directory = Path(os.environ.get("LOCALAPPDATA", str(Path.home()))) / "UTS POI Creator"
                self.report = record_game_exit(root, directory, code, mode, monotonic()-started, self.version)
            except OSError:
                pass
            finally:
                try:
                    session.cleanup()
                finally:
                    self.finished.set()

        Thread(target=clean_on_exit, name="POI inspection", daemon=False).start()

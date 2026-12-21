"""Exercise the native file picker inputs without opening a dialog or editing a save."""
import os
from pathlib import Path
import sys
import tempfile
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "Desktop"))
from poi_desktop import DesktopApi, game_save_directory


with tempfile.TemporaryDirectory() as root, patch.dict(os.environ, LOCALAPPDATA=root):
    folder = Path(root) / "UnderTheSandREDUX" / "Saved" / "SaveGames"
    assert game_save_directory() == ""
    folder.parent.mkdir(parents=True)
    assert game_save_directory() == str(folder.parent)
    folder.mkdir()
    assert game_save_directory() == str(folder)
    api = DesktopApi()
    api._pak = Path(root) / "stock.pak"
    api._window = Mock()
    picker = api._window.create_file_dialog
    picker.return_value = None
    assert api.choose_test_save() == {"cancelled": True}
    assert picker.call_args.kwargs["directory"] == str(folder)
    assert api.save_workflow("choose-save", {}) == {"cancelled": True}
    assert picker.call_args.kwargs["directory"] == str(folder)
    assert api.save_workflow("choose-pak", {}) == {"cancelled": True}
    assert not picker.call_args.kwargs["directory"]
    picker.return_value = [str(Path(root) / "manual.sav")]
    assert api.save_workflow("choose-save", {})["name"] == "manual.sav"
    assert picker.call_args.kwargs["directory"] == str(folder)
    picker.return_value = None
    api.save_workflow("choose-save", {})
    assert api._save_pois["save"].name == "manual.sav"
    assert not list(folder.iterdir())
print("Default Windows SaveGames location, fallback, custom file and cancellation passed.")

Baron's POI Creator - Under the Sand Edition 0.10.2
Community Windows release

Requirements
- Windows 10 or 11 x64 with the Microsoft WebView2 Runtime installed.
- A local copy of UNDER the SAND for the stock asset catalog and maps.
- The stock asset pipeline targets Steam build 24481784.

Getting started
1. Extract the ZIP and run Baron's POI Creator - Under the Sand Edition.exe.
2. The app searches Steam libraries. If prompted, select the stock
   UnderTheSandREDUX-WindowsNoEditor.pak in the game's Content/Paks folder.
3. Wait for first-run setup to finish. The editor opens in its own window.
   Later launches use the local cache. The editor works offline after setup.
4. Use Open project and Save project for .uts-poi.json files.

Editing
- Layout switches between Classic (default), Studio, Canvas and Survey.
- Shift-click adds objects. Shift-drag empty space to box-select.
- Ctrl+G groups, Ctrl+Shift+G ungroups and Alt-click selects one member.
- Save a selection under Prefabs. Choose Place, rotate with R and click.
- Pick a fence or pole, choose Line and mark the start and end.
- Right-drag orbits the selection. F centers it. Click an interior prop
  through a shell to select it. Position arrows use Snap (0.01 m if off).
- Drag the center sphere to move a selection across the XY plane.
  Handles preview live. Hold Shift for precision or press Esc to cancel.
- X moves screen-right, Y moves toward the camera and Z raises the selection.
  Mirror view flips the 3D view horizontally. Saved coordinates stay unchanged.
- Surface snap uses the highest overlapping visible support.
- Generate POI offers Nuclear plant and Underground. Use Infrastructure only
  to add power poles with overhead wires or railway scenery to an existing map.
- Choose a working elevation to build below ground. Return to All levels
  to see the surface again. Terrain lets you preview custom cuts and save
  them in projects. Restore original openings before PAK export.
- Select a building and use Interior to isolate reachable rooms.
- Regenerate previews changes to specific generated layers.
- Walk uses WASD, drag to look, Q/E height, Shift for speed and Esc to exit.
- Review opens estimated project checks. Hidden items still export.
- Recovery keeps eight recent editing sessions in local storage.
  Download projects separately before clearing application data.

This release includes the POI generator, terrain clutter, 3D handles and
Workshop. Stock meshes, textures, 258 stock tiles and 22 stock POIs are read
from your own installation. Optional add-on vehicle previews are excluded
from this community package.

Playable PAK export
Start with a new 45 x 60 m plane and place stock mesh buildings or props.
Choose Export Playable PAK and save the generated PAK. With the game closed,
place it beside the stock PAK in UnderTheSandREDUX\Content\Paks. Existing
stock POIs remain eligible and new world generation can select the added POI.
Use Include other saved POI projects to build one PAK with multiple POIs.
Keep the same project order on re-export if a save already refers to those POIs.
Stock underground terrain 07, 10, 11 and 12 can also be used. Keep interactive
actors at their original transforms. Traversal still needs in-game testing.
All five bases support item, car, trailer, vending machine and buried secret
spawners. New item points reuse stock loot settings from that base.
Verify spawning in game.
Road tools, other new Blueprint actors, stock world tile edits and larger planes
need additional export support. The game archive and saves are read-only
to the editor. Share JSON projects for others to build from their own game.

Troubleshooting and removal
Setup writes a log to %LOCALAPPDATA%\UTS POI Creator\setup.log. The first
launch takes longer while it builds the preview library. To remove the app,
delete the extracted executable and the UTS POI Creator folder in LocalAppData.
Keep any .uts-poi.json files you saved separately.

Made for the UNDER the SAND community with Codex assistance. Uses Python,
Pillow, PyInstaller, pywebview, and Microsoft WebView2.

UNDER the SAND POI Creator 0.5.2
Community Windows release

Requirements
- Windows 10 or 11 x64 with the Microsoft WebView2 Runtime installed.
- A local copy of UNDER the SAND for the stock asset catalog and maps.
- Verified with Steam build 24481784.

Getting started
1. Extract the ZIP and run POI Creator.exe.
2. The app searches Steam libraries. If prompted, select the stock
   UnderTheSandREDUX-WindowsNoEditor.pak in the game's Content/Paks folder.
3. Wait for first-run setup to finish. The editor opens in its own window.
   Later launches use the local cache. The editor works offline after setup.
4. Use Open project and Save project for .uts-poi.json files.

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
Road tools, the spawn-point palette, stock tile edits and larger planes
need additional export support. The game archive and saves are read-only
to the editor. Share JSON projects for others to build from their own game.

Troubleshooting and removal
Setup writes a log to %LOCALAPPDATA%\UTS POI Creator\setup.log. The first
launch takes longer while it builds the preview library. To remove the app,
delete the extracted executable and the UTS POI Creator folder in LocalAppData.
Keep any .uts-poi.json files you saved separately.

Made for the UNDER the SAND community with Codex assistance. Uses Python,
Pillow, PyInstaller, pywebview, and Microsoft WebView2.

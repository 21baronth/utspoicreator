Baron's POI Creator - Under the Sand Edition 0.18.0
Community Windows release

Requirements
- Windows 10 or 11 x64 with the Microsoft WebView2 Runtime installed.
- A local copy of UNDER the SAND for the stock asset catalog and maps.
- Export templates were checked against Steam builds 24481784 and 27473603.

Getting started
1. Extract the ZIP and run Baron's POI Creator - Under the Sand Edition.exe.
2. The app searches Steam libraries. If prompted, select the stock
   UnderTheSandREDUX-WindowsNoEditor.pak in the game's Content/Paks folder.
3. Wait for first-run setup to finish. The editor opens in its own window.
   Later launches use the local cache. The editor works offline after setup.
4. Use Open project and Save project for .uts-poi.json files.
5. Try examples/Roadside Diner.uts-poi.json and press F6.

Editing
- Ctrl+Z undoes an edit. Ctrl+Y or Ctrl+Shift+Z redoes it.
- Architect is the default. Project holds file actions, generation, recovery
  and the save finder. Choose Build, Roads, Terrain, View or Inspect above the map.
- Hover over an asset for a larger preview. Use the star for favorites or +
  to add it to a collection. Filters include group, size and export type.
  Verify PAK candidates with Check export before building.
- Drag a card onto Perspective, Top or Blueprint to place one copy. Click a
  card for repeated placement. Library choices stay local to this profile.
- Use the cube or view menu to inspect elevations. Press M and click twice
  to measure on the ground or elevation plane. Esc clears the ruler.
- Inspect shows bounds, alignment guides, estimated overlaps and spawner
  locations. Confirm the final area at export and test collisions in game.
- Open Spawn report in Scene to compare save copy, F6 Survival and new world
  rules. World loop and More Items preview the effect on vehicle unlocks and
  loot rolls. The report includes hidden and locked markers.
- Choose Needs review and click a row to focus a marker. Clearance rings
  show nearby conflicts. Checks use 3D distances between markers. Use Set
  on ground for a buried secret above the sand. Test actual spawns with F6
  Survival because the report cannot see existing objects in a save.
- Filter to Loot and choose Select editable for batch item and Always Spawn
  edits. Choosing an item restores its template rule. Ctrl+Z undoes the batch.
- Ctrl+K searches commands. Shift+Space focuses the viewport. Esc restores it.
- Drag a divider to resize a panel or double-click to reset its width.
  Panel buttons collapse each side. Narrow windows show one side at a time.
- The sun or moon switches Workshop Dark and Architect Light. The editor
  remembers your theme, panels and layout. Classic, Studio, Canvas and Survey
  remain available. Choose Classic again after upgrading if you prefer it.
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

Terrain and roads
Open examples/Hillside Bend.uts-poi.json to try a graded turn. Select the
curve, choose Grade road, enter 1.40 m and enable Match adjoining straight
roads. Compare the cut and fill, apply the grade and inspect it with F6.
Ctrl+Z restores the terrain and road geometry in one step.

- Roads → Draw road lets you set a width, snap ends, constrain angles to
  45-degree increments and chain several segments. Done ends the chain.
- Select a road to switch surfaces or extend an endpoint. Straight roads can
  split in half. Round A or Round B trims two matching perpendicular roads
  and inserts a level bend. This needs enough room for the curve.
- On a 45 x 60 m desert plane without openings, Grade road reshapes the
  roadbed. Set end heights for straights, or one level for bends and junctions.
  A shoulder continues the bed and Blend softens its edges. The outside
  border stays at zero. Check raised and buried sections with Validate.
- Select a building and use Level foundation for a pad under its footprint.
  The optional object adjustment moves unlocked non-road objects by the
  change in ground height at their pivots. Check interiors separately.
- Terrain → Sculpt includes Level rectangle and Terrace. Shift-click samples
  the ground. The bracket keys change radius. Slope map switches to Top view.
- Curves use overlapping stock panels. Graded panels and sculpted ground
  are experimental. Inspect joins in game and test driving before sharing.

Test in Game (F6)
Use your installed game as the source. The editor tests unsaved edits in a
clean temporary copy with a private profile. Other mods are left out. Allow
room for the stock archive if Windows temp storage is on another drive.
- Flying camera opens the POI alone. Choose daylight or low sun and a
  starting view. Use WASD and the mouse. Survival systems are inactive.
- Survival starts on a road facing the POI. Choose a stock world saved on
  foot, then select a road. Vehicles stay at their saved locations. The
  checkpoint is reused for this session until you choose another file.
  The temporary copy can preview a car and trailer before normal unlocks.
  Use a world without a trailer to preview a trailer marker.
Close with Alt+F4. Progress in the test copy is discarded.
On larger blank planes, center the 45 x 60 m frame around a selection or
drag it on the map. Straight roads are trimmed. Red footprints may overhang.
Save project copy keeps the full design open.

Playable PAK export
Use a new 45 x 60 m plane or edit a copy of any of the 22 stock POIs.
Choose Export Playable PAK. Drop saved projects into the lineup, order them
with the arrows and give each POI a distinct Name in PAK. Save lineup keeps
editable project copies in resolved slot order after a check. Load lineup
replaces the list with those snapshots. Save project copy extracts one.
Replace from file updates an entry under the same name. Save the lineup
before switching projects.

Choose Check export for the controller, slots, size and SHA-256. Click a
flagged current placement to fix it, then reopen export. Other entries stay
in the list. Review any omitted objects. Save report downloads the details.
Choose Export PAK and save outside the game folder. The file and its map list
are verified before replacement. Use Open folder to find the PAK, or select
a map and choose Find POIs in a Save to look up its slot.

Flat roads, bends, T junctions and crossings use stock meshes. Select an
item spawner to choose a template item or set the game's Always Spawn flag.
New worlds choose vehicle markers across the world and roll vending
machines by chance. To refresh a POI in a save, assign it to its current
road and save a copy. Edited copies and ZIPs allow one undiscovered car
and one trailer (world loop 3 or later). Existing vehicles stay in place.
Clear vending markers get stocked machines. Leave room around each marker.
Buried secret spawners work on the flat base and all 22 POI templates.
Place them at the sand surface, away from vehicles and vending machines.
New worlds choose secrets by chance. F6 Survival, playtest ZIPs and edited
copies add one at each clear marker. Refreshing preserves partial digging
but can restore fully excavated secrets. Re-export any PAK that skipped
your markers before refreshing the save.
New worlds roll loot once. F6 Survival, playtest ZIPs and edited copies
add loot from named Creator PAKs using Always Spawn and More Items.
To refresh an empty POI, assign it to its current road and save a copy.
Existing items stay in place. Matching items within 50 cm are skipped.
Refreshing can replace items you collected or moved. Keep the original.
Export supported objects only can
skip terrain-following roads and unsupported actors. Click a flagged
placement to review it. Stock terrain and openings copy over.
With the game closed, copy the generated file beside the stock PAK in
UnderTheSandREDUX\Content\Paks. Keep the existing project names if re-exporting
an installed named PAK. Older PAKs require the original project order.

Find POIs in a Save
Choose a saved game and matching custom PAK, or open the finder from the
export screen. Search roads or select a numbered dot on All roads. Use
Nearest free road for a connected stock road. Save route writes directions.

For a test, select a POI and road, then choose Prepare test. To start close
to the POI, use a world saved on foot and enable Start the test on foot near
the POI. Vehicles stay behind. The checkpoint uses the displayed destination
and any other queued POIs. Review road changes, spawns and directions.

- Launch test runs the last verified export from this session in a private
  game copy. Close with Alt+F4. Launch again from the same review to replay
  the checkpoint. Use F6 instead to preview unsaved changes.
- Create playtest ZIP saves the matching PAK, reviewed checkpoint and
  PLAYTEST.txt. Read the setup steps and back up original files first.
- To edit a save separately, use Assign to selected slot or Refresh on this
  road. Check swaps and use Undo to reverse queue changes. Save edited copy
  uses only the queue, retains the player position and rolls spawns again.
  Close the game and back up the original before replacing it with the copy
  under its original filename. Keep the matching PAK installed.

Troubleshooting and removal
Setup writes a log to %LOCALAPPDATA%\UTS POI Creator\setup.log. The first
launch takes longer while it builds the preview library. To remove the app,
delete the extracted executable and the UTS POI Creator folder in LocalAppData.
Keep any .uts-poi.json files you saved separately.

Made for the UNDER the SAND community with Codex assistance. Uses Python,
Pillow, PyInstaller, pywebview, and Microsoft WebView2.

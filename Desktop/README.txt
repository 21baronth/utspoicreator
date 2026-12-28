Baron's POI Creator - Under the Sand Edition 0.26.0
Community Windows release

Requirements
- Windows 10 or 11 x64 with the Microsoft WebView2 Runtime installed.
- A local copy of UNDER the SAND for the stock asset catalog and maps.
- Export templates were checked against Steam builds 24481784 and 27473603.

3D level slices
Select a building and choose Slice levels. Use the structure menu to switch
buildings. The detector measures flat covered floors, including basements.
Use + and - to visit the next detected floor. For small, open or sloping spaces,
choose Manual levels and set Floor and Height in metres.
Show all levels removes the cut. Existing geometry and export data are unchanged.

Getting started
1. Extract the ZIP and run Baron's POI Creator - Under the Sand Edition.exe.
2. The app searches Steam libraries. If prompted, select the stock
   UnderTheSandREDUX-WindowsNoEditor.pak in the game's Content/Paks folder.
3. Wait for first-run setup to finish. The editor opens in its own window.
   Later launches use the local cache. The editor works offline after setup.
4. Use Open project and Save project for .uts-poi.json files.
5. Try examples/Roadside Diner.uts-poi.json and press F6.

Modular construction
1. Open examples/Dusthaven Service Station.uts-poi.json. The workshop
   has a 6 m gate and the rest stop has a three-sided brick wall.
2. On a new site, open Build → Construct. Draw a path or use Trace lot.
   Drag corners or enter X and Y. Choose a side under Opening to leave
   a gap. Inspect the 3D preview and choose Build panels. Ctrl+Z undoes
   the entire run. Ungroup to adjust panels separately.
3. Select models first to use Align, Pivot or Surfaces. Choose three
   separate groups for equal gaps. Click the plan to set a custom pivot
   or sample a support at the selection center. Check for undersides,
   overhangs, slopes and angled joints in 3D and with F6.
4. Toggle Magnet to join one model to a nearby edge or corner. Adjust
   the capture range and turn on live dimensions under Construct.

Prefab Workshop 2.0
Open Build → Prefabs and choose Café terrace. Set Columns to 3 and
enable Link copies in this project. Place the row. Select one group
in Scene and reopen Prefabs. Use Replace models, preview a replacement
and choose Review sync. Verify the plan before Update linked copies.
Ctrl+Z undoes the update. Detach copy keeps one group independent.

New variant starts a separate draft. In Connection points, name a
point and pick it on the plan. Use Nest another set to join a second
prefab at that point. The nested set is a snapshot. Save to library
or Export JSON before closing the app. Use Randomize each copy for
repeatable changes to spacing and rotation in the editor.

Placing sets and sharing packs
1. Open Build → Prefabs. Choose Café terrace or select objects before
   opening the workshop. Drag the 3D view to orbit. Scroll to zoom.
2. Set Columns to 3 and Rows to 2. Adjust the gaps in metres. Choose
   Center layout on site. Click or drag in Site, or enter X and Y.
3. Place at X, Y adds all six groups in one edit. Ctrl+Z undoes it.
   Place with cursor lets you rotate with R and Shift-click to repeat.
   Ctrl+C and Ctrl+V copy selections across projects in one session.
4. Save to library keeps a local copy. Export JSON saves the selected
   set. Export library backs up all saved sets. Import JSON reads packs
   or project placements. Save imports keeps the imported sets locally.
5. Check Validate, Spawn report and Check export. Review slopes, loot
   references and stock actors. Prefabs omit terrain and test plans.
6. Try Import JSON → examples/Courtyard Sets.uts-prefabs.json. The pack
   contains Motor court, Sidewalk café and Loading yard. Turn off Group
   each copy to keep the smaller groups editable separately.

Drive and access
1. Open examples/Diner Drive Test.uts-poi.json. Choose Inspect → Drive.
   Press Play or scrub the path to follow the pickup into the middle bay.
   Enable Tow trailer and check the gold trailer track for tight turns.
   Drag on the elevation chart, use Next warning to inspect issues or
   save the measurements as a CSV file.
   Switch Plan to 3D follow or Driver view. Drag to look around, use Fit
   to reset and choose Save view for a PNG. Select Pause on warning for
   closer inspection. The preview uses simplified clearance models.
2. Click the map to add rear-axle points, drag to adjust and right-click
   to remove. Shift-click near a leg to insert a waypoint. Edit waypoints
   lets you set precise coordinates, split a leg or snap to a road.
   Trace road follows the selected road. For a turn at a junction, choose
   Route by road, click a start and then a destination on a mint road.
   Esc cancels. Check the turns and clearance after routing. Use Keep plan
   and save the project to preserve the route. F6 lets you drive it yourself.
   Inspect → Route overlays saved paths and bays on the viewport.
   Open Compare all vehicles to check eight models solo and towing.
   Select a cell to inspect its first warning. Save report includes the
   completed comparison and turn directions for the selected vehicle.
   In Report, click a gold dot or filter by category, text or coordinates.
   Pick a finding to see suggested steps. Repeated clicks on the same
   spot cycle through overlapping checks.
   Add all 16 vehicle setups includes the comparison in both reports.
   Save illustrated report writes one offline HTML file with the linked
   map, charts, findings, walking legs, parking and saved starts. Use the
   layer switches to simplify the map, then print to PDF in your browser.
   Review the site and start names before sharing.
3. In On foot, choose Set start and click a starting point. Click another
   point for a walking route. Try Show vehicle clearance instead to see
   where the chosen vehicle has room to approach from the boundary.
   Choose a destination from the list and select Walk in 3D. The slider
   scrubs the route. Drag to look around and choose Map to edit again.
   Pin destination to save the end. Use Add stop for up to 12 visits.
   Under Walking stops, Add nearby collects reachable spawners, building
   approaches or parking aisles. Shorten walk tries a shorter order and
   Return to start closes the loop. Try Pause at stops and Next stop.
   Mark stops for F6 saves individual starts. Keep plan and save the
   project. The F6 walking start faces the first distinct stop or the end.
   Route around possible parked vehicles tests all car and trailer sites
   together. Actual spawns vary. The option changes the walking preview.
4. In Parking, set the angle and count. Fit sizes the bays for the vehicle
   selected in Drive. Choose Find space and Next space to search along
   roads, or click a row center and choose Face road.
   Bay spawners assigns markers individually. Car + trailer uses opposite
   ends of the row. Allow 4.5 m between car and trailer markers. Repeated
   markers of one type are alternative locations. Normal world rules apply.
   Pave pad and Grade driveway add real road panels.
   Level pad and Grade driveway reshape the ground and leave props in
   place. Ctrl+Z undoes a row addition. Removing just the outline keeps
   the road panels, terrain changes and markers. Edit row can change the
   outline and add markers. Existing placements stay where they are.
   Choose Check bays to inspect each space. Mark drive out saves a solo F6
   start. Walk from aisle sets the walking start beside the selected bay.
   In Drive, start on the aisle side and use Finish in bay for an approach.
   Find approach checks routes from boundary roads to the selected bay.
   Find unmarked bay skips car and trailer markers across the row.
   Choose a suggestion and scrub the slider. The final approach may cross
   open ground. Use this path replaces the route. Esc leaves it unchanged.
   Use path & mark start also adds an F6 start. Undo restores the path
   and leaves the start in Test starts. Keep plan to save both.
   In Drive, Parked vehicles checks possible full-size cars and trailers
   at ground-level markers. They appear gold in 3D. This setting stays
   fixed across vehicle comparisons. Game spawn rules are unchanged.
5. Open Report to locate issues. Scores and vehicle footprints are estimates.
   Save map exports a full-site PNG with the current test settings.
   Use Check export to verify the PAK and F6 to test actual collisions.
   Route lines and bay outlines remain in the editable project only.
6. Pause Drive or a 3D walk and choose Mark test start here. Set the name
   and heading with Update. Locate centers the map. Preview shows the
   estimated view. Keep plan and save the project to store up to 24 starts.
   Diner Drive Test includes a Wrangel approach and a walk by the garage.
   Use Test in F6 or pick a saved test start in F6. Test starts remember
   positions and headings. The vehicle starts stationary with any hitched
   trailer straight behind it. Use an open 45 x 60 m desert site.
   Choose Locate. Drag the selected number to move the start or its arrow
   tip to turn it. Enter X, Y and heading for precise edits, then Update.
   In Preview, turn the camera and choose Use heading. Orbit vehicle
   shows the rig and trailer. Undo move steps back through these edits.
   F6 shows an estimate for saved starts, walking points and path ends.
   The white arrow shows the first 2 m. Switch the vehicle or trailer to
   check the new outline. Verify actual obstacles and spawns in game.
   Review a matching full-site start in the planner, then choose Find
   nearby position. Compare up to five samples within 10 m. Use position
   moves the start without changing the heading. Choose Keep plan.
   Compare setups here checks all eight vehicles solo and towing at the
   same rear axle and heading. Add as new start keeps a separate log.
   Open T... selects an existing match. A detached trailer parked behind
   the vehicle is a temporary F6 option.
7. Open Test starts → Playtest log. Record Passed or Needs work and add
   a short note. Next to test skips current passes. A matching F6 run
   on the full site offers a shortcut in the status bar after the game
   closes. Keep plan and save your project. Both reports include notes.
   Retest marks a change to the site or start. Manual results do not
   affect layout scores. Check again after changing saves or game builds.
   Save all test starts as CSV includes the checks and your notes.

Editing
- Ctrl+Z undoes an edit. Ctrl+Y or Ctrl+Shift+Z redoes it.
- Architect is the default. Project holds file actions, generation, recovery
  and the save finder. Choose Build, Roads, Terrain, View or Inspect above the map.
- Browse Buildings, Props or Spawn points by category. Open a folder and
  subfolder to see thumbnails. Search opens matching folders temporarily.
  Collapse all closes folders on this tab. Grid switches to a flat list.
  Your view and open folders are remembered on this device.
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
- Use Build → Prefabs to save a selection or place a starter set.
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
- Open examples/Sundown Motor Lodge.uts-poi.json and select Motel 01.
  Build > Interior opens Interior Designer. Pick a floor and room.
  Gold shapes preview additions. Orange areas mark estimated door clearance.
  Use Fit against wall or click a shelf in Place on shelf or table.
  Edit in viewport isolates the floor and lets you adjust the cut height.
  Use Designer to return to the plan or Exit to show the whole POI.
  Verify access in game. The plan uses approximate preview geometry.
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
- Survival starts on foot on a road facing the POI. Choose a stock world
  and a road. To start inside the site, set a walking point on clear ground
  in On foot and choose Keep plan & test on foot. This requires an open
  45 x 60 m desert plane. Vehicles stay at their saved locations. The
  checkpoint is reused for this session until you choose another file.
  The temporary copy can preview a car and trailer before normal unlocks.
  Use a world without a trailer to preview a trailer marker.
- Driving test starts you in a fueled vehicle. Use a stock save and select
  a road. Face the POI, follow the road in either direction, or start at
  either end of a saved drive path on an open 45 x 60 m desert plane.
  The test replaces a matching car and cargo in the temporary copy only.
  Start hitched or park a small trailer behind the car using a world with
  no existing trailer. Leave room behind the car. C changes the camera.
  To repeat the start, close the game and press F6 again.
Close with Alt+F4. Progress in the test copy is discarded.
If an isolated test fails, check the local diagnostic summary at
%LOCALAPPDATA%\UTS POI Creator\last-failed-test.txt
It records the last failed test only. A successful test leaves it intact.
For a regular installed game, check the game's Saved\Crashes folder.
On larger blank planes, center the 45 x 60 m frame around a selection or
drag it on the map. Straight roads are trimmed. Red footprints may overhang.
Use Center plan to frame the drive path, walking start and parking. Only
complete paths and rows inside the frame carry over to the smaller copy.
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

World Architect
Choose Project → World Architect and open a game save. The road survey
works without a custom PAK. Click a tunnel to see the destination biome
and stops along the way. Choose Map entry or Saved position for the route.
Save map writes a PNG. Save survey exports a read-only JSON report with
the saved player coordinates, road assignments and tunnel destinations.
Use a custom PAK in Save Finder for estimates of the next POI draw.

Road IDs after a tunnel can be uppercase. The editor preserves these IDs.
If road samples are missing or distant, a start may use estimated ground
height. Verify clearances in game. For driving on these maps choose a
saved vehicle start or an endpoint of a planned route.

Find POIs in a Save
The game save picker starts in
%LOCALAPPDATA%\UnderTheSandREDUX\Saved\SaveGames
for Save Finder, World Architect and F6. If the folder does not exist,
choose a .sav file manually. No slot is selected automatically.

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

# Playable PAK verification

The tests used **UNDER the SAND** Steam build `24481784` and POI Creator `0.5.2` on Windows. Each test used an isolated game copy and an isolated save folder.

## Natural generation

The game mounted its stock PAK and a locally exported Windmill Yard PAK. The export was built from the stock world controller. Four independent New Game runs used the default gameplay settings. The first three rolled only stock POIs. The fourth autosave recorded these road and POI assignments in its `SavedWorld` data.

| Road chunk | POI |
| --- | --- |
| `ROAD_Biom1_43` | `PLACE_09` |
| `ROAD_Biom1_17` | `PLACE_23` (Windmill Yard) |
| `ROAD_Biom1_14` | `PLACE_03` |
| `ROAD_Biom1_37` | `PLACE_02` |
| `ROAD_Biom1_04` | `PLACE_12` |
| `ROAD_Biom1_16` | `PLACE_13` |

The original autosave was preserved. A copy with an adjusted player position and camera rendered both windmill towers in the game, with its POI assignments intact.

## Compatibility smoke test

The separate test mounted Tweaks and Fixes 1.23.2, SIERRA 0.8.18, and their compatibility PAK. The exporter preserved the effective compatibility controller and changed `MapsCount_Places` from 22 to 23. The exported controller header was byte-identical to the compatibility override, and its payload differed by one byte. An isolated copied save streamed Windmill Yard and stock `PLACE_01` with all three mod PAKs present. This covered world loading and POI streaming. Individual mod features were outside the test scope.

## POI Creator 0.10.0

- All 22 stock POI templates were cooked and read back on Steam builds `24481784` and `27473603`. The readback checked the original landscape samples and openings, exported actor references, and retained ladder data.
- A two-project export preserved its installed slot IDs when the input order changed. On build `27473603`, the export check selected the installed BaronCombined controller.
- The save round trip on build `24481784` assigned the named Windmill Yard to the nearest connected road without changing the source save. The previously verified `ROAD_Biom1_33` screenshot save locates the attachment at world X 1,071 m and Y −4,828 m, within about 15 m of the player's saved position.
- An isolated game reached its main menu with the 0.10.0 PAK installed. A fresh drive to the custom POI and live traversal of the additional templates remain unverified for this version.

## POI Creator 0.11.0

- Playtest ZIP round trips preserved the exact exported PAK and the save slot. Rebundling the checkpoint kept its pinned road and identical save bytes. Two isolated saves covered different nearest road choices.
- The game loaded the Windmill Yard bundle at the original saved player position. A scripted pass visited the route checkpoints in order, including the left turn at `CORNER_Biom1_06`, and reached the attachment on `ROAD_Biom1_33`. The game streamed both `PLACE_23` windmill meshes and rendered them in a screenshot.
- The scripted pass repositioned the player at the road checkpoints. A spawned test car entered its controlled state but did not move under the scripted throttle, so continuous driving remains unverified.

## POI Creator 0.12.0

- The Windows app built a fresh preview cache from a local installation. A WebView2 test loaded a generated diner, edited loot settings, used undo and redo, checked the playable PAK and opened the F6 dialog.
- The area picker extracted 64 of 65 placements from a 300 × 300 m project and trimmed a 200 m road. The original project stayed open at full size. Geometry tests covered 72 road headings.
- In a temporary game copy, the inspection map opened directly with a moving camera. Windmill Yard, the diner, road junctions and curved roads were checked in game. The temporary profile was removed after exit.
- F6 survival loaded a private checkpoint from a test save on an inactive desktop. The player started on `ROAD_Biom1_17` facing the diner about 53 m away. The on-foot ZIP check compared the save against an ordinary pinned copy. Only the player's translation and rotation changed.
- On builds `24481784` and `27473603`, the export tests read back all 22 stock landscapes and 584 item spawner copies. In a separate instrumented survival run, the five water bottle spawners had the expected positions, item class and Always Spawn flag. Calling the game's item generation event produced all five items. Automatic triggering in the loaded save was not confirmed for either the test spawners or stock controls.

## POI Creator 0.12.1

- In an isolated new world, the game generated all 20 guaranteed water bottles at four custom POIs. Loading an existing world skipped generation at both custom and stock POIs.
- A copied save with five guaranteed bottles loaded all five at the expected positions. A second export of the unchanged copy added zero items. A separate on-foot playtest ZIP produced all 10 expected items in survival, including canned beans, water and fuel. These checks did not call individual spawners.
- On builds `24481784` and `27473603`, automated checks covered 584 spawners across 22 templates, 20 item categories, same-road refreshes and playtest ZIPs. The F6 staging check verified that the private checkpoint contained the five test items before launch.
- The editor preserves existing loose items. Refreshing a checkpoint after taking or moving loot can refill those placements.

## POI Creator 0.12.2

- A fresh isolated survival world spawned one car and five vending machines at custom markers. In another isolated run with the world loop set to 3 before generation, the game picked a custom trailer marker. No individual spawn event was called.
- Loading a previously generated save with nine custom markers initially produced no matching objects. With the fix, the temporary preview checkpoint loaded a Wrangel, one small trailer and three vending machines.
- A playtest ZIP from a test save set to loop 3 loaded a Cobra, its hood, a trailer, three vending machines and a water bottle. Saving in game and reloading kept them at the custom POI. Refreshing the game-written checkpoint added nothing and left the bytes unchanged.
- Automated checks on Steam builds `24481784` and `27473603` cover mixed item and vehicle markers, trailer progression, repeat exports and ZIP contents. Tests checked object placement and persistence. Driving, hitching and vending purchases were outside these checks.

## POI Creator 0.12.3

- In a fresh isolated survival world, the game generated five secrets at 25 custom markers. In an existing save the old playtest ZIP loaded five markers and no secrets at the test POI.
- The updated ZIP loaded all five secrets at the expected positions and orientations. A scripted call to the game's Dig function reduced one mound's vertical scale from 0.60 to 0.50. The game saved and reloaded that depth. Refreshing the game-written checkpoint left its bytes unchanged.
- Export and readback checks covered all 22 stock terrain templates on Steam builds `24481784` and `27473603`. A fresh world generated secrets on custom maps using all three previously unsupported bases, `PLACE_06`, `PLACE_09` and `PLACE_22`.
- These checks cover automatic placement, partial digging and persistence. They do not verify a complete shovel interaction or the reward after excavation.

## POI Creator 0.19.0

- A named F6 driving start placed a fueled Wrangel and hitched trailer at the approach inside Diner Drive Test. Changing cameras showed the trailer and driving forward carried it past the buildings. The source save remained byte-identical. Readback tests compared named starts against equivalent driving and walking checkpoints and rejected invalid indices, mismatched modes and out-of-bounds starts.
- The example’s second saved start opened on foot facing the garage gap, even when the test player was initially seated. The browser preview and game showed the small building on the left and the garage on the right. The two starts were present in the Windows ZIP, which contained no PAK or save files.

- A separate F6 test began with a temporary checkpoint that placed the player in a Pickup. Survival opened on foot at a planned point on the Diner street. The player walked past the diner. The source file stayed unchanged. Automated checks also compared vehicle positions before and after dismounting.
- Repeating the same start with a destination 12 m along +X turned the player toward the gap between the small building and garage. Walking forward passed through that gap. Comparing the views exposed a reversed left and right axis in the 3D planner. Both replay cameras now use the game’s orientation. Route tests cover diagonal corner blocking, a gap in a wall, a steep step, a gentler detour and height changes.
- The area picker recentered a 200 × 130 m project and downloaded a smaller editable copy with all three drive points and the parking row. The large project stayed open. Node tests also checked omitted rows and walking starts at the frame edges.
- The 3D replay checks cover all eight vehicle profiles, trailer wheels, camera axes, motion on a graded road and a wall behind the vehicle. WebView2 exercised both camera modes and returned to the walking planner. The browser exported PNGs from both cameras and a rotated trailer view.
- Each of the eight F6 models loaded in an isolated survival checkpoint with a small trailer. In separate runs the Pickup, Wrangel, Cobra, Farmer, Varan, Sparrow, Hamster and Bear accelerated from the road onto sand. The source save stayed byte-identical. A Pickup also started on a drawn path on Hillside Bend and drove up the approach.
- The browser test opened Diner Drive Test, showed the saved path in perspective and blueprint views, adjusted waypoints, scrubbed the elevation chart, saved a CSV and a text report and exported a PAK. A path into the middle bay passed the sample check. The first bay produced a warning about its car marker. Resizing a parking outline preserved all object placements. Undo restored the original project.
- Road routing checks covered bends, T and cross junctions, a shorter path around a loop, a disconnected spur, a height step and grade-separated roads. The browser routed from the Diner street over the driveway to the parking pad. Numeric waypoint updates, insertion, road snapping, removal, reversal and project undo preserved the original scene after undo.
- The browser traced a 92.8 m loop with three walking stops, paused the 3D preview at the first stop and exported the map, CSV and leg report. A 12-stop route through the Diner site shortened from 166.7 to 126.7 m. Reordering could be undone. Creating the 12 F6 starts twice left the count unchanged on the second attempt.
- An isolated Survival run started the three-stop loop facing its first stop at the garage gap. Walking forward passed between the garage and the small building. The source save remained byte-identical. The vehicle clearance toggle increased a 13.1 m walk through an empty parking bay to 13.8 m around a simulated Pickup.
- A comparison of the same waypoints across all eight vehicles, solo and towing, flagged six combinations on a 6.6 m turn. Returning to the wider approach cleared the turn warnings. The browser verified selection of a warning, report contents, undo and redo. Separate arrival checks cover vehicle and trailer overhang at the destination bay.
- The illustrated report opened locally with no network dependencies. Browser checks covered a 390 px screen, map links in both directions, layer visibility, all 16 vehicle comparisons, an empty route, PDF printing and names containing HTML. A stress scene produced 290 findings. Filtering, paging beyond 120 and locating overlapping pins preserved the full report. On the Diner site, selecting the last path warning opened Drive at the final sample.
- The Bear fit warning opened a 3.2 × 7 m bay preview. Cancel left the original project intact. A walking access warning opened the route on foot. After switching projects, canceling and restarting **Add all 16 vehicle setups** produced a fresh comparison in the tour report, alongside four walking legs and five saved test starts.
- The Windows build opened Diner Drive Test, previewed the T1 Wrangel and hitched trailer from outside and launched that setup through F6 in a private game copy. After closing the game, the status bar returned to T1 with the result still unset. Entering a result and note, keeping the plan and reopening F6 showed the note. **Next to test** selected T2 on foot. Undo restored the project and the input save stayed byte-identical.
- Browser checks covered dragging the saved position and heading, canceling with Esc, out-of-bounds coordinates, matching the camera heading and undoing a move. A changed marker or start required a retest. The notes survived a project round trip and appeared as text in both reports. A simulated launch with a different vehicle withheld the shortcut.
- On Diner Drive Test, **Find unmarked bay** skipped the car marker in bay 1. The 60.8 m solo Pickup approach to bay 2 had no sample warnings. The 14.2 m approach from the opposite boundary flagged a tight turn. With a trailer the suggested 56.5 m path flagged overhang at the destination. The browser verified cancellation, restoring the 3D view, scrubbing a warning, applying a route, undo and saving the same start twice without duplicates.
- From the Windows editor, an isolated F6 run launched the suggested T3 Pickup and trailer about 22.7 m before the site center. The rig started on the road and moved forward. The original save was unchanged. This check covered the starting position and hitch. It did not establish that the entire turn and parking maneuver are feasible in game.
- Start checks cover a wall in the first 2 m, an outside vehicle origin, raised pavement and a detached trailer over the site edge. The nearby search preserved heading, avoided blocked walking cells and returned no samples on a completely obstructed site. A browser test with a simulated F6 bridge switched vehicles, tried both path ends and the walking point, opened the selected start in the planner and verified preview, cancel, use, retest and undo.
- The Windows editor flagged a Wrangel trailer extending past the edge at Y −29 m. The first suggested position moved the rear axle to Y −23.5 m and preserved the 90° heading. In an isolated F6 run the rig started on the road and moved forward. Returning to T1, recording a result, advancing to T2 and undoing the log edit left the source save byte-identical.
- The browser switched from T1 to a Bear with a trailer in the F6 dialog, compared 16 setups and added a solo Cobra with its own result. Opening the existing Wrangel again preserved its prior result without creating another start. The downloaded CSV round-tripped multiline notes, commas and quotation marks and kept formula-like text literal.
- A clearance test with the center of a car marker 4.1 m from a straight driving path passed for a parked Cobra and flagged the nose of a parked Bear. Turning that Bear by 90° cleared the conflict. Report exports, 3D parked models, saved settings and comparison invalidation were checked in the browser.
- A local geometry sweep combined eight vehicle profiles, eight row headings and four parking angles. All 978 returned paths finished with the modeled vehicle center within 5 mm of the target bay center. Of 256 configurations, 88 had no suggested route. The search is bounded and a suggested path can still have warnings. A separate synthetic 250 × 250 m site with 200 road pieces, 2,300 props and 12 bays completed the search and returned 24 alternatives.
- A second isolated Diner drive test used **Mark drive out** in the middle bay. The Pickup faced the aisle, drove over the driveway and crossed the street. An on-foot F6 test of a separate three-bay row showed one vehicle and one trailer in opposite bays. Both tests preserved the source save. The browser also checked mixed-marker spacing, adding a marker to an existing row, searching for space and exporting the graded row.
- The tests check approximate geometry against known slopes, road joins, isolated rooms, vehicle tracks and parking layouts. They do not establish the minimum turning radius of each vehicle in game or verify every doorway, parking maneuver and combination of surface, vehicle and trailer.

## Prefab workshop · v0.20.0

- The packaged Windows editor loaded at 100%, 125% and 150% display scaling. A rotated 3 × 2 terrace produced 30 objects in six groups. One undo restored the source project. Shift-click placed a copy without leaving move handles over the next target.
- Browser checks covered an older IndexedDB entry, repeated placement, copying between projects, site positioning, undo, library transfer and duplicate imports. A malformed file in a multi-file import left the previous library intact.
- The browser exported Motor court, Sidewalk café and Loading yard individually. Each PAK manifest identified its expected map. The Windows ZIP includes the Courtyard Sets JSON pack. It contains asset references and transforms only.
- The Windows editor imported the same pack and placed all three layouts into one flat 45 × 60 m project. All 94 placements had distinct IDs. F6 loaded the first on-foot start in an isolated game copy. A garage, a parked vehicle and the café seating were visible. The input save remained byte-identical. This check covered the starting view. It did not verify every individual prop or guarantee vehicle spawns in other saves.

## World Architect · v0.21.0

- On Steam build 27473603, the four stock templates resolved 39, 35, 33 and 37 connected chunks. Six saved worlds covered all four templates. The loop-seven Biome 3 save produced eight connected POIs and eight attachment points, up from zero with the case-sensitive lookup. The saved road identifiers remained uppercase.
- All 144 standard straight road packages across Biomes 1, 3 and 4 returned an attachment and a walking candidate. Of these, 92 used road samples and 52 used terrain estimates. The latter include road variants 05, 25 and 40 in Biomes 1 and 4, where the closest road sample was over 160 m away. Two identical attachment transforms on variant 40 are treated as one. Different transforms remain ambiguous.
- Isolated F6 survival runs loaded Roadside Diner about 44 m from the player in Biome 3 on loop seven and on road 25 of Biome 1. Both starts faced the site and the original saves remained byte-identical. The tests checked the initial view. Terrain estimates can miss other actors or obstacles. They are excluded from automatic vehicle placement.
- Browser checks covered both exits, the entry route, PNG and JSON downloads, a road handoff into Save Finder, estimated custom POI odds and preparing a walking checkpoint. Windows UI checks passed at 100%, 125% and 150% scaling.
- Reproduce the graph and terrain tests with `node tests/world-atlas.cjs` and `python tests/world-atlas.py <stock-pak> [stock-save ...]`. Pass ordinary generated saves with a known player location. Save-based checks never write to the source files.

## Modular construction · v0.22.0

- Run `node tests/construction.cjs` for geometry and project checks. Pass a prepared asset cache directory as the first argument to include Dusthaven’s stock references, footprint limits and workshop gate clearance.
- In the browser, a 74-panel perimeter with a 6 m gate survived undo and redo. A three-point wall produced 13 panels at 960 × 600 and exported to a playable PAK. Separate checks covered magnetic dragging, equal gaps, custom pivot rotation, invalid support positions and four sampled heights on Park Table 01.
- Opened the 67-placement Dusthaven project and checked the browser export against the project. All 30 fence and 12 brick panels were present in the live level actor list with matching mesh, location, rotation and scale after accounting for the map origin.
- The Windows ZIP passed archive integrity and editor file comparisons. The packaged editor passed `tests/architect-ui.py` at 100%, 125% and 150% scaling, including invalid gate width, plan, 3D preview and undo.
- A Windows F6 walking test in an isolated copy loaded Dusthaven at the Workshop gate start facing the garage. The source save remained byte-identical. This verified the initial view. It did not exercise every collision or the full drive route.

## Prefab Workshop 2.0 and game saves · v0.23.0

- Run `node tests/prefabs.cjs` with an optional prepared asset cache directory. The checks cover legacy packs, slot and ownership mapping, project reload, incomplete or locked copies, rotated assemblies, named points, scoped replacements and repeatable layouts.
- Browser checks placed three linked cafés, replaced three tables in one edit, verified undo and redo, detached one group, exported a garage with a nested supply pallet and checked the resulting playable PAK. The previous library, import and export checks passed too.
- The ZIP passed integrity and editor source checks. The packaged editor passed `tests/architect-ui.py` at 100%, 125% and 150% scaling including linked placement and undo.
- Both Windows game save dialogs opened at the active Windows profile’s SaveGames path in a private desktop test. Both were cancelled. Run `python tests/save-directory.py` for missing folders, manual files and cancellation. The browser checks exercised the named picker and the ordinary file input fallback.
- Six private game runs closed with code 0 after an Alt+F4 window message. They covered the base game, Dusthaven, both cases with copies of 11 installed mods and another project with two separate save slots. The latter export omitted two unsupported objects. These runs used isolated profiles, disabled Steam and sound, and did not reproduce the reported fatal exit. The affected export and matching crash context were unavailable.
- Run `python tests/inspection-exit.py` for the diagnostic summary, including a simulated nonzero exit with no crash context, a truncated report and filtering of private fields.
- Two more exits through the editor launcher covered the PAK and save checkpoint and F6 camera paths. Both returned code 0, removed the temporary game, left the source save unchanged and produced no failure report.

## Interior Designer · v0.24.0

- Run `node tests/interior-designer.cjs <prepared-cache>` against the game asset cache. The local catalog produced 40 enterable building previews and 44 floor plans. Tests cover two-story placement, rotation, mirroring, shelf levels, hidden obstructions and doorway clearance. Preview geometry can miss a door or mistake a covered outdoor area for a room.
- In Edge, Dusthaven received a workshop, a wall shelf and a box on a sampled support. The cut slider, undo, redo and playable PAK export passed. A second export furnished all eight motel rooms with 41 props. The editor isolated each level and left the upstairs passage clear.
- Five isolated game launches used a copied save and the exported motel PAK. The roadside view, one ground-floor room and one upper-floor room loaded with the expected building or furniture visible. The other two runs stopped during loading. Each simulated Alt+F4 returned 0, with no crash context and an unchanged source save. These checks did not reproduce the reported fatal error. Some vegetation was visible through the ground floor. Walking access to every room remains unverified.
- The Windows archive passed integrity and extracted source comparisons. `tests/architect-ui.py` exercised the packaged editor at 100%, 125% and 150% scaling, including a diner preset, cut height and undo. All JavaScript tests, Windows save picker and exit diagnostics, plus seven PAK and save regression scripts passed.

## Asset categories · v0.24.1

- Expanded every folder in the stock browser catalog and verified 204 building assets, 1,089 props and 11 spawn points. Checked the third level of the modular kits, grid pagination, filter reset and layout switching.
- The packaged Windows editor passed `tests/architect-ui.py` at 100%, 125% and 150% scaling. Checks include temporary search expansion, return to the previous scroll position, folder persistence after reload and access to favorites, recently placed assets and collections.
- The ZIP passed integrity checks. Extracted editor files and bundled examples matched the release sources.

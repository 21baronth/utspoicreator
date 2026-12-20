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

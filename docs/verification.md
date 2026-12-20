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

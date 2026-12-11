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

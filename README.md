# Baron's POI Creator - Under the Sand Edition

> Unofficial community project by 21baronth. Read [IndieMax’s Modding Policy](https://steamcommunity.com/sharedfiles/filedetails/?id=3857664895) and the [project guidelines](MODDING_POLICY.md) before use or distribution.

[**Baron's Mod Hub**](https://21baronth.github.io/utsmods/) · Browse all UNDER the SAND mods and tools

A standalone 3D editor for designing roadside points of interest for **UNDER the SAND**. Browse stock buildings and props, arrange them in the viewport, generate layouts, and save editable `.uts-poi.json` projects.

**[Baron's POI Creator - Under the Sand Edition · Field Guide v0.10.0](docs/POI_Creator_Field_Guide_0.10.0.pdf)** · Illustrated PDF, 20 pages. Build a roadside diner, sculpt terrain, generate settlements and export a playable PAK.

## In your browser

Open the [online editor](https://21baronth.github.io/utspoicreator/) and choose `UnderTheSandREDUX-WindowsNoEditor.pak` from your local game installation. If you use mods, choose the `Paks` folder so the exporter can check for world controller overrides. The browser reads the selected files locally and caches the generated previews on your device. Setup can take a while the first time.

Chrome and Edge can remember your PAK or folder. If your browser asks again, click **Reconnect saved game files** and choose **Allow on every visit** when offered. **Forget saved PAK** clears the saved selection. Browsers without persistent file pickers continue to use manual import.

The online editor downloads the playable PAK through your browser. With the game closed, move it to `UnderTheSandREDUX/Content/Paks` beside the stock PAK.

## Export a playable POI

1. Create a new **45 × 60 m** plane and place stock mesh buildings or props. You can also open the [Windmill Yard example](examples/Windmill%20Yard.uts-poi.json).
2. Choose **Export Playable PAK**. Select **Include other saved POI projects** to put several POIs in one PAK. The exporter assigns slots starting at `PLACE_23` and keeps the stock POIs in the world generator.
3. Close the game and place `UnderTheSand_POICreator_100_P.pak` beside the stock PAK in `UnderTheSandREDUX/Content/Paks`. Start a new world to roll a fresh POI list. Keep the projects in the same order when re-exporting for a save that already uses them.

Playable export targets Steam build `24481784`. The exporter supports stock static meshes on flat or sculpted desert or the original terrain of PLACE_07, PLACE_10, PLACE_11 and PLACE_12. Imported interactive actors on those four templates retain their original behavior data when kept in place. All five bases support adding, moving, rotating and scaling item, car, trailer, vending machine and buried secret spawners. New item points reuse stock loot settings from the selected base. Vehicle and vending spawners use stock templates from other maps. Exported references and transforms have been checked by reading back the PAK. Actual spawning still needs in-game testing. Moving or adding other Blueprint actors, drawing procedural streets, editing other stock terrain or using larger planes requires project-only saving. The new underground templates have been checked by reading the exported data back. Player traversal still needs in-game testing. Share projects so other players can export using their own installation.

## Sculpt a hill (0.10.0)

1. Start a blank **45 × 60 m** desert plane and click **Sculpt**. Stock tiles and underground openings are separate workflows.
2. Choose **Raise**, set radius to 8 m, strength to 200 cm and falloff to 100%. Click once near the middle for a two-metre hill. Drag to extend a ridge. Switch to **Smooth** for softer edges. The outer row stays level.
3. Use **Lower**, **Flatten**, **Ramp**, **Erosion** or **Restore** as needed. Shift-click to sample a target height. For a ramp, drag from its start towards the target elevation. Erosion softens steep slopes. The 3D overlay marks half-metre intervals.
4. By default each unlocked object moves by the height change at its pivot. Turn this off for buildings or grouped furnishings that must keep a fixed elevation. Check foundations and entrances manually. Click **Done** to resume placement. Ctrl+Z undoes a stroke, and Reset terrain restores the whole plane.
5. Save the project before exporting. Version 1 JSON stores an optional 46 × 61 grid in centimetres with a ±20 m limit. Use this or a newer compatible editor to reopen it.

**Experimental PAK export.** The exporter writes the stock PLACE_08 landscape height textures and PhysX collision samples. Test a fresh world separately before using an edited save. In-game driving, walking, lighting and distant LOD transitions still need verification. Painted openings cannot be combined with sculpting.

## Underground and infrastructure

- On an empty 45 x 60 m plane, open **Generate POI** and select **Underground**. Pick the procedural stair shelter or a stock underground section. Choose **Stairs / -5 m** in the floor picker to furnish the new shelter. Choose **All levels** to return to the surface view.
- Use **Terrain** to inspect entrances, paint openings, fill cells or undo brush strokes. These edits are saved in the project and previewed in 2D and 3D. Freehand cuts cannot yet be cooked for the game. **Restore original openings** returns to the template mask. Stock world tiles remain read-only.
- Choose **Nuclear plant** for an industrial site sized to the current map. The generator looks for a clear parcel and adjusts the tower count, service buildings and equipment. Dense sites include perimeter fences with access gates.
- Select **Power pole network**, **Train tracks & sidings** or both alongside a scenario. Choose **Infrastructure only** to extend an existing map. Power poles follow a consistent side of roads, the plant aisle, tracks or an empty map perimeter. Straight, clear runs get overhead wires when the matching stock meshes are available. Rail uses gently graded straight runs and adds passing loops where space allows. These are editable scenery meshes. They do not simulate train traffic or electricity.

## Add custom POIs to an existing save

In the online editor, choose **Add POIs to a Save** and select the `.sav` and the custom PAK you plan to install. Assign a custom map to a specific road slot, use **Force as first encounter** to fill the nearest slot along the roads from your saved position, or randomize the remaining custom maps across available stock slots. For the first POI of a fresh run, generate the world and save in the starting area before using the first-encounter option. At a fork, follow the route toward the road chunk shown in the editor.

The editor downloads a separate edited save. Close the game, back up the original, and place the edited copy in its slot using the original filename. Keep the selected custom PAK installed. Other road assignments and saved item data are preserved, except that moving a custom POI already present swaps its original slot with the destination.

## Verification

On Steam build `24481784`, an unmodified New Game autosave selected `PLACE_23` on `ROAD_Biom1_17` alongside five stock POIs. The isolated game had only its stock PAK and a locally exported POI PAK. A separate test streamed the custom POI and a stock POI with Tweaks and Fixes 1.23.2 and SIERRA 0.8.18 enabled. [Verification details](docs/verification.md)

## Build from source

Use 64-bit Python 3.13 on Windows. From the repository root, run:

```powershell
python -m pip install -r requirements-build.txt
python Desktop/build_release.py
```

The Windows ZIP is written to `Releases/`. The build uses checked-in source and produces a package that reads game assets locally at runtime.

## Workspaces and editing

**Classic** is the default. The Layout menu remembers your choice locally. **Studio** uses a two-column library and an amber inspector. **Canvas** moves the library to a horizontal dock with a category filter. Toggle Scene to free up the right side. **Survey** has a light interface and shows the 3D generator preview beside the map when WebGL 2 is available. In the new layouts the Project menu holds New, Open and stock imports.

| Tool | How to use it |
| --- | --- |
| Selection | Shift/Ctrl-click or Shift-drag from empty space to select several objects. Drag to move them. R rotates about the active object. Ctrl+D duplicates and Ctrl+Z undoes a batch. |
| 3D navigation | Right-drag to orbit the selected model. F centers it without changing zoom. Shift + right-drag pans. A direct mesh hit on an interior prop takes priority over the building shell. |
| Coordinate arrows | X, Y and Z use the Snap distance, with a 0.01 m step when off. Each step preserves the current offset. You can still type precise coordinates. |
| 3D handles | Drag the center sphere to move the selection across the XY plane. X moves screen-right, Y moves toward the camera along the ground and Z moves up. The arrow rotates and S scales a single model. **Mirror view** flips the 3D camera horizontally without changing saved coordinates. Hold Shift for fine control. All handles preview live. Release to commit, Esc to cancel, Ctrl+Z to undo. |
| Groups | Ctrl+G creates a named group. Ctrl+Shift+G ungroups. Alt-click selects an individual member. Generated buildings also select their attached interiors by default. |
| Surface snap | Places or drags a single object onto the highest overlapping visible mesh or terrain. Switch off for manual heights. |
| Prefabs | Select objects, name a prefab, then use Place in any project in this browser. R rotates the preview. |
| Line | Choose a prop and mark two endpoints. Use zero spacing for contiguous panels or a positive distance for poles. Maximum 500 objects per operation. |
| Interior | Select a building with reachable mesh floors. The editor isolates it and uses a cutaway in 3D. Choose a fine grid for furniture. Esc exits. |
| Regenerate | Preview generated furniture, indoor loot, clutter, nature or a generated batch. Preview points show replacements in green and removals in coral. Room generation needs upright, unscaled buildings. Earlier project versions have no generation tags, so their objects are treated as manual. |
| Scene | Search by name, group, locked or hidden. Hide and lock affect editing only. Both remain in saved projects and exports. |
| Walk | WASD moves, drag looks around, Shift increases speed, Q/E changes eye height and Esc restores editing. This camera follows terrain without simulating player collisions. |
| Validate | Automatic checks after edits flag missing references, duplicates, boundary and footprint issues. Select an issue to focus it. These estimates do not guarantee in-game compatibility. |
| Recovery | The eight most recent editing sessions are stored locally in IndexedDB when available. Restore a copy from Recovery. Download projects for durable backups. Clearing site data removes local prefabs and recovery copies. |

Run `node tests/edit-tools.cjs` for placement and validation checks.

## Settlement generation

Open **Generate POI** and expand **Advanced generation rules**. Pick the lead scenario, settlement size, street layout and condition. Dense and Standard set an initial building density. Adjust the sliders after selecting the preset. Use the same seed, settings, map, assets and existing objects to reproduce a layout.

**Roll seed to fit** finds the first usable layout. **Find best seed** compares the preview with eight new candidates. You can cancel by closing the dialog. The score weighs connectivity (20), accessibility (20), property spacing (15), density (15), model variety (10), stories (10), terrain (5) and landmark visibility (5). A high score is a planning aid. Check the result in 3D, especially estimated entrances, terrain and sight lines.

- Size is a target. Automatic mode can fill multiple stock-tile blocks with up to 20 buildings each. Explicit sizes target 1–60 buildings across the settlement.
- Full street templates need an empty flat plane at least 96 m on both axes and multiple sites. On other maps, layout choices guide extensions around existing roads, slope and obstructions. Existing placements are always retained.
- Interior zones use reachable mesh floors and furniture groupings. The editor estimates doors from covered floor transitions and uses known front directions when necessary. Conditions affect prop choices, furnishing disorder and loot. Open parking bays are reserved space.
- Generation does not change PAK export restrictions. Save larger layouts as editable projects.

For regression checks, run `node tests/settlements.cjs <local-preview-directory>` with a local directory containing the generated catalog.js, stock-tiles.js and scene-meshes.js. No game assets are bundled with the tests.

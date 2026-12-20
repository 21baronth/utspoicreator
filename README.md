# Baron's POI Creator - Under the Sand Edition

> Unofficial community project by 21baronth. Read [IndieMax’s Modding Policy](https://steamcommunity.com/sharedfiles/filedetails/?id=3857664895) and the [project guidelines](MODDING_POLICY.md) before use or distribution.

[**Baron's Mod Hub**](https://21baronth.github.io/utsmods/) · Browse all UNDER the SAND mods and tools

A standalone 3D editor for designing roadside points of interest for **UNDER the SAND**. Browse stock buildings and props, arrange them in the viewport, generate layouts, and save editable `.uts-poi.json` projects.

**New in v0.18.0** · [Draw and grade roads](#draw-and-grade-roads), round corners, level building foundations and inspect slopes. Try [Hillside Bend](examples/Hillside%20Bend.uts-poi.json) to see a pair of inclines meeting a level curve.

**[Illustrated field guide v0.18.0](https://21baronth.github.io/utspoicreator/docs/POI_Creator_Field_Guide_0.18.0.pdf)** · 32 pages. Start in Architect with Roadside Diner, lower the curve in Hillside Bend, inspect spawn points, export a lineup and find your POI in a save. Click the contents, bookmarks or troubleshooting rows to jump to a task.

**[Printable quick reference v0.18.0](https://21baronth.github.io/utspoicreator/docs/POI_Creator_Quick_Reference_0.18.0.pdf)** · Two pages of controls, road grades, marker clearances, test modes and installation paths. Print double-sided in landscape.

<a href="https://21baronth.github.io/utspoicreator/docs/POI_Creator_Field_Guide_0.18.0.pdf"><img src="docs/poi-creator-field-guide-0.18.0.png" width="590" alt="Open the illustrated POI Creator field guide featuring a vintage architectural drawing of Roadside Diner"></a>

For the original toolbars, see the [Classic field guide v0.12.3](docs/POI_Creator_Field_Guide_0.12.3.pdf).

Created with Codex assistance. The guide cover uses an AI-generated illustration of Roadside Diner.

## In your browser

Open the [online editor](https://21baronth.github.io/utspoicreator/) and choose `UnderTheSandREDUX-WindowsNoEditor.pak` from your local game installation. If you use mods, choose the `Paks` folder so the exporter can check for world controller overrides. The browser reads the selected files locally and caches the generated previews on your device. Setup can take a while the first time.

Chrome and Edge can remember your PAK or folder. If your browser asks again, click **Reconnect saved game files** and choose **Allow on every visit** when offered. **Forget saved PAK** clears the saved selection. Browsers without persistent file pickers continue to use manual import.

The online editor downloads the playable PAK through your browser. With the game closed, move it to `UnderTheSandREDUX/Content/Paks` beside the stock PAK.

## Test in Game on Windows

[Download the latest Windows x64 release](https://github.com/21baronth/utspoicreator/releases/latest). Extract the ZIP and run **Baron's POI Creator - Under the Sand Edition.exe**.

From version 0.12.0, press **F6** in a local Windows build. The editor uses the current scene, including unsaved edits. It stages a clean game copy with its own profile and leaves the installed PAKs and original saves alone. Allow space for a temporary copy of the game archive when the Windows temp folder is on another drive.

| Mode | What to do |
| --- | --- |
| Flying camera | Open just the POI. Start at the current 3D camera, near the selection, at eye level, overhead or from either side. Pick daylight or low sun. Fly with WASD and look with the mouse. |
| Survival | Choose a stock world saved on foot and pick a road. The test uses a copy of that checkpoint with the POI assigned and the player on the road facing it. Cars stay where they were. The editor remembers the checkpoint for this session. Choose the save again to refresh it. |

Close the game window with **Alt+F4**, change the scene and press F6 again. Test progress is temporary. Use **Export Playable PAK** to keep a build or test with installed mods.

For other flat plane sizes, **Test in Game** and **Export Playable PAK** open an area picker. Select a landmark first or drag the 45 × 60 m frame. Objects are included by pivot, with red warnings for footprints crossing the edge. Straight roads are trimmed to fit. **Save project copy** downloads the extracted area and keeps the full design open.

## Export a playable POI

1. Design on a **45 × 60 m** plane, use **Stock POIs → Edit copy**, or open [Roadside Diner](examples/Roadside%20Diner.uts-poi.json) or [Windmill Yard](examples/Windmill%20Yard.uts-poi.json).
2. Choose **Export Playable PAK**. Drop saved project files into the window or choose **Add saved projects**. Use the arrows to order up to 77 POIs. **Name in PAK** changes the name in the lineup and export while keeping the open project unchanged.
3. Select a project to review its site plan, roads, spawners and local warnings. **Check export** builds the PAK in memory using the available game files. It resolves slot IDs, checks the active controller and shows the exact size and SHA-256 checksum. The browser can only check the PAKs you selected. Choose the full Paks folder to include installed mods.
4. Choose **Export PAK**. On Windows, save outside the game folder. The editor checks the staged file and its map list before replacing your previous output. The browser verifies the bytes before starting the download. If the build changes after the check, run **Check export** again.
5. Close the game. Back up any old Creator PAK outside Paks and copy `UnderTheSand_POICreator_100_P.pak` beside the stock PAK in `UnderTheSandREDUX/Content/Paks`. Keep the exact filename. Start a new world for natural generation, or select a map in the finished lineup and choose **Find POIs in a Save** to open its slot and plan a route.

### Reviewing and reusing a lineup

- **Blocked** means the exporter cannot write the PAK yet. Click a flagged placement from the current project to focus it. Make your correction and reopen export. The current snapshot refreshes and the other entries stay in the list. For larger layouts, confirm the export area again.
- **Review** marks an estimate, such as a footprint crossing the edge or a tight spawner layout. **Omitted** identifies a placement excluded by **Export supported objects only**. Check every omission. The project keeps the original objects. **Save report** downloads a text record of the slots, issues and available build details.
- **Save lineup** downloads a `.uts-lineup.json` file with copies of all listed projects. After a check, it uses the resolved slot order. **Load lineup** replaces the export list with these snapshots and restores strict checks and slot preservation. It leaves the map in the editor open. Use **+ Current POI** to include it if needed.
- Use **Save project copy** on a saved snapshot to edit it separately. **Replace from file** updates that entry while keeping its export name. Save your lineup before opening another project or closing the editor.
- With **Keep installed slot IDs** on, existing names take priority over the order shown. New POIs follow in list order. Without an installed named PAK, slots start at `PLACE_23`. Changing a slot can change which POI appears on an existing road.

All 22 stock POIs can be used as templates. Their original heightfields and openings carry over, along with interactive actors kept at their original transforms and supported background actors such as lights and blocking volumes.

- Flat streets, town roads and dirt paths use stock panels. Straight sections, bends, T junctions and crossings export. Bends use overlapping short panels. On new flat planes, grass is cleared beneath the panels. Dirt uses a plain brown material.
- Add or move car, trailer, vending machine and buried secret spawners.

### Spawner inspector

1. Open **Scene → Spawn report** or search for it with **Ctrl+K** in Architect. The report includes all supported markers in the project, even hidden and locked ones. A smaller export area can contain fewer markers.
2. Choose **Save copy / playtest ZIP**, **F6 Survival** or **New world**. Adjust **World loop** to see the available car pool and trailer unlock. Toggle **More Items** to compare estimated loot totals for save copies. Preview controls leave the project and saves untouched.
3. Filter by type or **Needs review**. Click a row to center the marker, or turn on **Inspect → Spawners** in Architect and click an icon. A spacing warning links to the nearest conflicting marker. **Set on ground** aligns a marker with the terrain at its position.
4. For batch edits, filter to **Loot** and click **Select editable**. Pick an item from the current template or toggle **Always Spawn** for the selection. Choosing an item restores its template rule. **Ctrl+Z** undoes the batch. **Restore template spawn rule** clears a manual override while keeping the selected item.

**Clearance** shows horizontal rings for the selected vehicle, vending or secret marker in Architect. Red rings flag a nearby site within the indicated distance. The save editor compares positions in 3D. A marker directly above another can be clear even when the rings overlap on the map.

| Marker pair | Minimum separation for save copies |
| --- | --- |
| Car and trailer | 4.50 m |
| Vehicle and vending machine or secret | 2.80 m |
| Two vending machines, or a vending machine and a secret | 1.00 m |
| Two secrets | 0.50 m |

Multiple car sites are alternatives, as are multiple trailer sites. Loot has no spacing requirement between markers. For example, three ordinary markers yield two rolls in a save copy with More Items off. Existing matching items can reduce the number added. The inspector flags a secret more than 10 cm above or below sand as a placement tip.

The report estimates the layout before reading any save. Existing vehicles, discovered models, other roads, terrain and structures can affect the result. Use **Check export** for the final PAK and **F6 Survival** to test actual spawns.

### Buried secrets

Place a **Buried secret spawner** at the sand surface and leave room to dig. From v0.12.3, the flat base and all 22 stock POI templates support these markers. A new world picks locations by chance, so some markers can stay empty.

To test every clear marker, use **F6 Survival** or create a playtest ZIP. To refresh an existing stop, open **Find POIs in a Save** with the matching named Creator PAK. Select the POI, choose **Refresh on this road** and save a separate copy. Re-export the PAK first if an earlier export skipped your markers.

Copies add a secret at each marker clear of nearby vehicles, vending machines and existing secrets. They keep partially dug secrets intact. Refreshing can bring back fully excavated secrets, so keep the original save.
- Select an **Item spawner** to choose an item or use the automatic mix. **Always Spawn** guarantees a placement. The game rolls ordinary spawners when it generates a new world.

### Vehicles and vending machines

In a **new world**, the game picks a car marker and a trailer marker across the world. Trailers require world loop 3 or later and no existing trailer. Vending machines roll separately. A marker can stay empty.

**Save edited copy** populates queued Creator POIs. A **playtest ZIP** also includes the selected POI on the displayed road. To refresh an existing stop, open **Find POIs in a Save**, select the matching PAK and POI, then choose **Refresh on this road**. Save a separate copy. The result reports additions and explains skipped vehicle placements.

- The editor adds at most one eligible, undiscovered car across the queued roads. It keeps any existing undiscovered car in place. Roadside cars have their stock body panels and may need parts and fuel.
- The editor adds at most one small trailer, starting at world loop 3. It leaves an existing trailer where it is.
- Each clear vending marker gets a machine with three units. Existing machines keep their stock. Leave clearance around markers. The editor checks for nearby vehicles and vending machines, but buildings and terrain can still obstruct a placement.

**F6 Survival** can preview a car and trailer before their normal unlocks in the temporary copy. Use a test world without a trailer if you want to check a trailer marker. Flying camera mode only previews the scene.

### Loot in an existing world

Survival restores loose items from the save. Replacing a PAK or changing a road assignment alone won't roll new loot. From v0.12.1, **F6 Survival**, **Create playtest ZIP** and edited saves read active spawners from the matching named Creator PAK. The editor adds guaranteed items and a repeatable selection of ordinary items using the save's More Items setting. The flight camera only previews the scene.

To repair an empty POI, open the save and its PAK, select the POI and click **Refresh on this road**. Save a new copy. The editor keeps existing items, including loose items from a previous layout. It skips matching items within 50 cm of each placement. Refreshing can replenish collected or moved items, so keep your original save.
- **Export supported objects only** can omit roads that follow uneven terrain, other unsupported actors and unavailable meshes. Click a flagged placement from the open project to select it. The project keeps every placement. Restore hand-painted cuts before export. World-tile edits remain project-only.

The PAK records each project's name. By default, re-exporting against an installed PAK made with this version keeps its named projects in their existing slots and appends new POIs. Keep the existing project names and include all of them. Older PAKs show slot IDs and require the original project order. In the browser, select the full Paks folder to check installed mods and preserve named slots.

## Draw and grade roads

Open [Hillside Bend](examples/Hillside%20Bend.uts-poi.json), select the curve and choose **Grade road**. Lower the bend from 2.40 m to 1.40 m and enable **Match adjoining straight roads**. Compare the cut and fill and click **Apply grade**. Both approaches become gentler while their far ends stay fixed. **Ctrl+Z** restores all three segments and the terrain together.

### Lay out a road

1. In **Roads**, choose the surface and shape, then **Draw road**. Set a width and click the start and end. The readout shows length, heading and grade. For bends, length measures the straight distance between ends.
2. **Snap ends** picks a visible road endpoint within 0.85 m, including junction arms. This takes priority over grid snap and the **45°** angle constraint. **Chain** keeps the last end as your next start. Choose **Done** to finish.
3. Select a segment to change its surface or shape, extend a labeled endpoint, or split a straight in half. Splitting preserves the slope. Changing to a bend or junction levels the segment at its center height.
4. **Round A** or **Round B** appears where two unlocked, fixed-height straights of the same width and surface meet at a right angle. They need a shared elevation, room to trim the approaches and no third branch at that end. Preview the new bend before applying. Use a T or four-way junction for crossings.

### Shape the roadbed

On a **45 × 60 m desert plane without openings**, select a road and choose **Grade road**. Straight segments take start and end heights in metres. Use **Sample ends** to read the terrain or **Level at center** for a flat bed. Curves and junctions take one level. **Match adjoining straight roads** adjusts the immediately connected, visible and unlocked fixed-height straights. Check transitions where several roads overlap.

- **Shoulder** extends the bed beyond the pavement. **Blend** controls the transition into existing ground. The preview estimates cut and fill from the one-metre height grid. The outer border remains at 0 m.
- Select a building and choose **Level foundation** to level its footprint and set the base height. Optional object adjustment moves unlocked non-road placements by the height change at each pivot. Check groups, interiors and entrances afterward.
- **Validate** flags sampled sections more than 10 cm below ground or 20 cm above it, and grades above 12%. The editor limits grades to 30%. These are editing thresholds. Check road clearance and drivability in game.
- **Follow terrain** is a preview on uneven ground. Apply a grade on a sculptable plane to export pitched stock panels, or use **Fixed height** and check clearance. Reapply grading after moving or resizing the road. Terrain edits stay where you applied them.

## Sculpt a hill

1. Start a blank **45 × 60 m** desert plane and click **Sculpt**. Stock tiles and underground openings are separate workflows.
2. Choose **Raise**, set radius to 8 m, strength to 200 cm and falloff to 100%. Click once near the middle for a two-metre hill. Drag to extend a ridge. Switch to **Smooth** for softer edges. The outer row stays level.
3. Use **Lower**, **Flatten**, **Ramp**, **Erosion** or **Restore** as needed. Shift-click to sample a target height. For a ramp, drag from its start towards the target elevation. Erosion softens steep slopes. The 3D overlay marks half-metre intervals.
4. By default each unlocked object moves by the height change at its pivot. Turn this off for buildings or grouped furnishings that must keep a fixed elevation. Check foundations and entrances manually. Click **Done** to resume placement. Ctrl+Z undoes a stroke, and Reset terrain restores the whole plane.
5. Save the project before exporting. Version 1 JSON stores an optional 46 × 61 grid in centimetres with a ±20 m limit. Use this or a newer compatible editor to reopen it.

**Level rectangle** uses two opposite corners and the target height. The feather distance is radius times falloff. **Terrace** rounds heights toward the selected step. Use **[** and **]** to adjust the radius in half-metre steps. **Slope map** switches to Top view and colors the steepest triangle per metre from yellow at 8% to orange at 15% and red at 30%. The brush readout shows local slope, rectangle size or ramp grade.

**Experimental PAK export.** The exporter writes the stock PLACE_08 landscape height textures and PhysX collision samples. Hillside Bend was visually checked in the F6 flying preview. Curves use overlapping panels. Inspect seams and test driving, walking and distant transitions in your own layout. Painted openings cannot be combined with sculpting.

## Underground and infrastructure

- On an empty 45 x 60 m plane, open **Generate POI** and select **Underground**. Pick the procedural stair shelter or a stock underground section. Choose **Stairs / -5 m** in the floor picker to furnish the new shelter. Choose **All levels** to return to the surface view.
- Use **Terrain** to inspect entrances, paint openings, fill cells or undo brush strokes. These edits are saved in the project and previewed in 2D and 3D. Freehand cuts cannot yet be cooked for the game. **Restore original openings** returns to the template mask. Stock world tiles remain read-only.
- Choose **Nuclear plant** for an industrial site sized to the current map. The generator looks for a clear parcel and adjusts the tower count, service buildings and equipment. Dense sites include perimeter fences with access gates.
- Select **Power pole network**, **Train tracks & sidings** or both alongside a scenario. Choose **Infrastructure only** to extend an existing map. Power poles follow a consistent side of roads, the plant aisle, tracks or an empty map perimeter. Straight, clear runs get overhead wires when the matching stock meshes are available. Rail uses gently graded straight runs and adds passing loops where space allows. These are editable scenery meshes. They do not simulate train traffic or electricity.

## Find and assign custom POIs in a save

In the Windows app or browser, choose **Find POIs in a Save** and select your `.sav` and the custom PAK. The export report can open the finder with the new PAK already selected. Choose a POI by name to jump to its current road, view the route from your saved position, and see the entrance coordinates when the stock road has a single identifiable attachment point. The route estimates distance to the road chunk and lists the chunks in travel order.

### Pick a road and prepare a checkpoint

1. Search by road name, road number, POI name or PLACE ID. Switch to **All roads** above the map to select a numbered dot. **Focus route** shows just the selected approach. **Save route** downloads a text itinerary without editing anything. Distances follow road centers from the saved position and are approximate.
2. Choose **Nearest free road** to select the closest connected stock slot outside the queue. The **On foot** filter shows roads with a known walking start. Disconnected roads have no driving directions.
3. For a single test, select the road and choose **Prepare test**. To start close to the POI, use a world saved on foot and check **Start the test on foot near the POI** first. Only the checkpoint player moves. Vehicles stay behind.
4. Check the destination, changed roads, spawn counts and setup card. The checkpoint includes the selected POI on the displayed road plus any other queued POIs. If you select a different road for a queued POI, that road takes priority for the test. Resolve any conflicting assignment first.
5. **Create playtest ZIP** saves the matching PAK, the reviewed checkpoint under its original slot filename and `PLAYTEST.txt`. Back up the original files with the game closed before installation. Restore the bundled checkpoint to repeat the test. Repeated downloads from the same review keep the same checkpoint. Preparing a new test can roll different loot.

### Launch the exported POI on Windows

Export a PAK in this session and open **Find POIs in a Save** from the export screen or choose **Use last export**. After **Prepare test**, choose **Launch test**. The editor checks the exported file against its original checksum and runs the reviewed checkpoint in a temporary game copy with a private profile. No other mod PAKs are copied. Close with **Alt+F4** to discard progress. Launch again from the same review to restart with the same spawns.

**F6** still tests the current editor project, including unsaved edits. Choose Survival to see the approach coordinates, walking distance and original road assignment for a test save. Use the finder for a complete exported lineup. The browser and previously saved PAKs support the ZIP workflow.

### Save an edited copy

Use **Assign to selected slot** for a new destination or **Refresh on this road** to repopulate an existing POI. Moving an existing POI swaps its previous assignment with the destination. Check both sides of the swap. **Assign remaining POIs** fills stock slots nearby or at random. **Undo** reverses the last queue change, including a batch.

**Save edited copy** uses only the queued changes, keeps the original player position and rolls spawns separately. Close the game, back up the original and install the copy under the original filename. Keep the matching PAK installed. Refreshing can restore collected items and fully excavated secrets.

## Verification

On Steam build `24481784`, an unmodified New Game autosave selected `PLACE_23` on `ROAD_Biom1_17` alongside five stock POIs. The isolated game had only its stock PAK and a locally exported POI PAK. A separate test streamed the custom POI and a stock POI with Tweaks and Fixes 1.23.2 and SIERRA 0.8.18 enabled. [Verification details](docs/verification.md)

Version 0.10.0 reads back all 22 cooked stock templates on Steam builds `24481784` and `27473603`. The named export, road route, entrance coordinates and separate edited save were checked against an isolated game save.

## Build from source

Use 64-bit Python 3.13 on Windows. From the repository root, run:

```powershell
python -m pip install -r requirements-build.txt
python Desktop/build_release.py
```

The Windows ZIP is written to `Releases/`. The build uses checked-in source and produces a package that reads game assets locally at runtime.

## Workspaces and editing

**Architect** is the default workspace. Open **Project** for new planes, stock imports, generation, recovery and the save finder. The **Build**, **Roads**, **Terrain**, **View** and **Inspect** tabs switch tool groups above the map. **Validate** stays beside the status line. Use the sun or moon button to switch between Workshop Dark and Architect Light.

- Press **Ctrl+K** to find a command. Use the arrow keys and Enter to run it, or Esc to close.
- Press **Shift+Space** to focus the viewport. Press it again or use Esc to restore the workspace.
- Drag either divider to resize a panel, or focus it and press the arrow keys. Double-click to reset its width. The panel buttons beside the project name and viewport controls hide or show the library and scene. Narrow windows display one panel at a time.
- The editor saves the layout, theme and panel preferences locally. Earlier versions saved Classic automatically, so the first upgrade from Classic opens Architect. Select Classic again to keep it. Existing Studio, Canvas and Survey choices carry over.

**Classic** keeps the original toolbars shown in the v0.12.3 field guide. **Studio** uses a two-column library and an amber inspector. **Canvas** moves the library to a horizontal dock with a category filter. **Survey** has a light interface and shows the 3D generator preview beside the map when WebGL 2 is available.

| Tool | How to use it |
| --- | --- |
| Selection | Shift/Ctrl-click or Shift-drag from empty space to select several objects. Drag to move them. R rotates about the active object. Ctrl+D duplicates, Ctrl+Z undoes a batch and Ctrl+Y or Ctrl+Shift+Z redoes it. |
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

Run `node tests/edit-tools.cjs` for placement and validation checks and `node tests/spawners.cjs` for marker spacing, loot and progression rules.

### Asset browser and viewport

1. In Architect, select **All** to search across categories. Use **Filters** to narrow by group, longest dimension or export type. **PAK candidates** includes stock meshes and supported spawners. Run **Check export** to verify your map against your game files.
2. Adjust **Size** to resize the thumbnails. Hover over a model for a larger preview and its X × Y × Z dimensions in meters, when available. Use **☆** to favorite it or **+** on its card to add it to a collection. The menu above the results lists favorites, the last 40 distinct assets placed and your collections. The library stays local to this editor profile.
3. Drag a card to **Perspective**, **Top** or **Blueprint** for a single placement. Click a card for repeated placement. **Ctrl+Z** undoes a drop. Blueprint shows footprints and road edges without terrain textures.
4. Click a face on the orientation cube or use the view menu below it. Check heights from **Front**, **Back**, **Left** or **Right**. Drag the center sphere in an elevation to adjust horizontal position and height while keeping depth fixed. Shift + right-drag pans. Right-drag returns to orbit.
5. Press **M** and click two points. The ruler shows straight-line distance and height change. It samples the ground or working plane in plan and perspective views, and the displayed vertical plane in elevations. Press **Esc** to clear it.

Open **Inspect** for four optional overlays. These settings stay local and the markings never enter your exported POI.

| Overlay | What to look for |
| --- | --- |
| Bounds | Gold outlines the map. On other flat plane sizes, cyan shows a 45 × 60 m reference centered on the selection or origin. Confirm the final area in the export picker. |
| Guides | Dashed lines show nearby pivot alignments along X and Y. Snap still controls placement. |
| Overlaps | Red footprints flag estimated issues such as building overlaps, roads crossing buildings, duplicates and overhangs. Open **Review** for details. Check actual collisions in game. |
| Spawners | ◆ loot, C car, T trailer, V vending machine, × buried secret, + other spawn point. An icon marks a location. The game decides what spawns. |

## Settlement generation

Open **Generate POI** and expand **Advanced generation rules**. Pick the lead scenario, settlement size, street layout and condition. Dense and Standard set an initial building density. Adjust the sliders after selecting the preset. Use the same seed, settings, map, assets and existing objects to reproduce a layout.

**Roll seed to fit** finds the first usable layout. **Find best seed** compares the preview with eight new candidates. You can cancel by closing the dialog. The score weighs connectivity (20), accessibility (20), property spacing (15), density (15), model variety (10), stories (10), terrain (5) and landmark visibility (5). A high score is a planning aid. Check the result in 3D, especially estimated entrances, terrain and sight lines.

- Size is a target. Automatic mode can fill multiple stock-tile blocks with up to 20 buildings each. Explicit sizes target 1–60 buildings across the settlement.
- Full street templates need an empty flat plane at least 96 m on both axes and multiple sites. On other maps, layout choices guide extensions around existing roads, slope and obstructions. Existing placements are always retained.
- Interior zones use reachable mesh floors and furniture groupings. The editor estimates doors from covered floor transitions and uses known front directions when necessary. Conditions affect prop choices, furnishing disorder and loot. Open parking bays are reserved space.
- Generation does not change PAK export restrictions. Save larger layouts as editable projects.

For regression checks, run `node tests/settlements.cjs <local-preview-directory>` with a local directory containing the generated catalog.js, stock-tiles.js and scene-meshes.js. No game assets are bundled with the tests.

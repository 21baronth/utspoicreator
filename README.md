# Baron's POI Creator - Under the Sand Edition

> Unofficial community project by 21baronth. Read [IndieMax’s Modding Policy](https://steamcommunity.com/sharedfiles/filedetails/?id=3857664895) and the [project guidelines](MODDING_POLICY.md) before use or distribution.

[**Baron's Mod Hub**](https://21baronth.github.io/utsmods/) · Browse all UNDER the SAND mods and tools

A standalone 3D editor for designing roadside points of interest for **UNDER the SAND**. Browse stock buildings and props, arrange them in the viewport, generate layouts, and save editable `.uts-poi.json` projects.

**New in v0.26.0** · Select a building and open **Slice levels**, or choose a structure from the panel. The editor measures covered floors and ceiling clearances from preview geometry, including connected underground slabs. The − and + buttons move between detected floors. Moving or scaling the structure refreshes the measurements. Elevations are in world metres. L1 is the lowest detected above-ground floor and B1 is the highest basement.

Choose **Manual levels** or edit either number for an override. Open platforms, sloping floors, small landings and incomplete meshes may need manual adjustment. The cut spans the whole scene. Detection does not change the building or the game's collision.

**v0.25.0** · Choose **Slice levels** below the 3D transform controls. Pick Ground, L2–L4, B1–B3 or Stairs. Enter a custom floor elevation and height in metres for uneven storeys. The − and + buttons move by one slice height. **Show all levels** restores the full view.

Slicing clips geometry across the entire viewport, including terrain and buildings that span several floors. It uses world elevations, with a 3 m default spacing and a 6 cm allowance below each floor. New placements use the selected elevation. Slicing itself changes no saved geometry or exported files. Use the existing working floor menu to switch back to filtering by object origin.

**v0.24.1** · Architect restores the [original asset categories](#asset-browser-and-viewport) for Buildings, Props and Spawn points. Search opens matching folders temporarily. Choose **Grid** to browse a flat list.

[Interior Designer](#interior-designer) adds floor plans, individual room measurements, adjustable 3D wall cuts and ten furnishing presets. Try the two levels of [Sundown Motor Lodge](examples/Sundown%20Motor%20Lodge.uts-poi.json).

[Prefab Workshop 2.0](#prefab-workshop) adds linked copies, variants, nested sets, connection points and model replacement. The Windows game save picker opens in the default SaveGames folder.

[Modular construction](#modular-construction) adds fitted fences and walls, magnetic placement, alignment, custom pivots and a surface picker. Explore [Dusthaven Service Station](examples/Dusthaven%20Service%20Station.uts-poi.json) or build your own workshop yard.

[World Architect](#world-architect) maps a saved world, reveals both tunnel destinations and shows which POIs are excluded from the next draw. Save Finder recognizes uppercase road names after tunnel crossings.

[Prefab workshop](#prefab-workshop) lets you assemble a café terrace, supply pallet, furnished garage, service bay or checkpoint. Preview a group in 3D, fill a row or grid and transfer your library between projects and computers.

**[Illustrated Prefab Workshop guide v0.24.0](https://21baronth.github.io/utspoicreator/docs/Prefab-Workshop-0.24.0.html)** · Download Courtyard Sets, Courtyard Stop and Sundown Motor Lodge. Follow nine illustrated lessons on placement, linked copies, model replacement, nesting and interiors.

[Check driving paths, walking access and parking](#drive-and-access) in Architect. Follow [Diner Drive Test](examples/Diner%20Drive%20Test.uts-poi.json) from the street into a parking bay. On Windows, start an [F6 driving test](#driving-test-on-windows) with a fueled vehicle and an optional trailer.

**[Illustrated field guide v0.24.0](https://21baronth.github.io/utspoicreator/docs/POI_Creator_Field_Guide_0.24.0.pdf)** · 44 pages. Follow Roadside Diner from placement to playtest. Turn to page 32 for driving and walking checks, World Architect, modular construction, linked sets and room planning.

**[Printable quick reference v0.24.0](https://21baronth.github.io/utspoicreator/docs/POI_Creator_Quick_Reference_0.24.0.pdf)** · Four pages of controls, construction, interiors, marker clearances, test modes and installation paths. Print double-sided in landscape.

<a href="https://21baronth.github.io/utspoicreator/docs/POI_Creator_Field_Guide_0.24.0.pdf"><img src="docs/poi-creator-field-guide-0.24.0.png" width="590" alt="Open the illustrated POI Creator field guide featuring a vintage architectural drawing of Roadside Diner"></a>

For the original toolbars, see the [Classic field guide v0.12.3](docs/POI_Creator_Field_Guide_0.12.3.pdf).

Created with Codex assistance. The guide cover uses an AI-generated illustration of Roadside Diner.

## In your browser

Open the [online editor](https://21baronth.github.io/utspoicreator/) and choose `UnderTheSandREDUX-WindowsNoEditor.pak` from your local game installation. If you use mods, choose the `Paks` folder so the exporter can check for world controller overrides. The browser reads the selected files locally and caches the generated previews on your device. Setup can take a while the first time.

Chrome and Edge can remember your PAK or folder. If your browser asks again, click **Reconnect saved game files** and choose **Allow on every visit** when offered. **Forget saved PAK** clears the saved selection. Browsers without persistent file pickers continue to use manual import.

The online editor downloads the playable PAK through your browser. With the game closed, move it to `UnderTheSandREDUX/Content/Paks` beside the stock PAK.

## Interior Designer

Select a visible, upright building and choose **Build → Interior**. In **Sundown Motor Lodge**, select **Motel 01** and switch to **Floor 2**. Click a room or use the room list. The plan follows the building's own axes, even when the building is rotated. Dimensions describe the usable span, and the area excludes walls and openings.

| Task | Steps |
| --- | --- |
| Furnish a room | Open **Dusthaven Service Station**, select **Garage 01**, then choose **Interior → Furnish room → Workshop**. Gold shapes show the proposed additions. Click **Add** to insert the batch. One **Ctrl+Z** in the viewport undoes it. |
| Fit a single prop | Choose **Fit against wall**, select a prop and click near the desired wall. Check the preview before adding it. |
| Put something on a shelf | Choose **Place on shelf or table** and a small object such as **Box 02**. Click an existing shelf on the plan and select a height. The editor samples the center and corners of the item. Try another point if no surface fits. |
| Find a blocked entrance | Orange marks estimated clearance. Red marks a potential obstruction. Use **Locate** to inspect it. Hidden objects count because they still export. |
| Inspect in 3D | Choose **Edit in viewport** to frame the room. Adjust the wall height slider, switch floors or place props manually. **Designer** returns to the plan. **Exit** restores the entire scene. |

The planner uses a 25 cm grid in the original building mesh. It estimates walkable space and openings from the preview. A covered balcony can appear as a room, and a narrow opening can disappear. Long, narrow passages are left clear. Upper floors require detectable covered surfaces with headroom. Check doors, furniture orientation, stair access and vegetation in game. Floor selection and wall cuts only affect the editor. Furniture exports as ordinary stock props.

## Modular construction

Open **Build → Construct** in Architect. Each preview stays separate from your project until you apply it. **Ctrl+Z** undoes the entire operation. Panels are ordinary stock props, so you can ungroup them, edit individual pieces or save a finished assembly in [Prefabs](#prefab-workshop).

### Build a gated yard

1. Start on an empty lot or select a building. Under **Fences & walls**, choose a panel. Click the plan to mark a path, use **Trace lot** for an inset perimeter or **Enclose selection** to leave clearance around a building.
2. Drag corners, right-click a point to remove it or enter exact X and Y coordinates. Hold Shift on the plan to bypass grid snapping. Wheel to zoom and right-drag to pan.
3. Choose a side under **Opening**. Set the gap to 6 m and the center to 50% for a driveway. The mint line marks empty space. The tool fits panels along their long axis and leaves room for the gap.
4. Inspect the **3D** preview. **Follow terrain** samples each panel at its center. Turn it off for one level run at the first point. Check steep slopes, angled corners and irregular meshes for gaps or overlap. Use **Build panels** when ready. Each build supports up to 100 points and 500 panels.

### Position models precisely

- **Magnet** catches nearby edges and corners when placing or dragging one model. Under **Viewport snapping & dimensions**, set the capture range, optionally match the nearest quarter turn relative to the neighbor, or enable live size and angle labels. These settings affect the main viewport immediately.
- **Align** matches a reference edge, center or rotation. For equal gaps or equal center spacing, select at least three separate models or groups. The two outer positions stay fixed. Spawners move as points and selected groups stay together.
- **Pivot** rotates the selection around its center, the primary model's pivot, a corner or an edge midpoint. Click the plan or type coordinates to use a custom pivot.
- **Surfaces** places the bottom of the selection on terrain or a chosen model. Select the items to move, then choose a support and click where their center should go. Pick a height and inspect the result in 3D. The list includes undersides. Heights use the preview mesh where available and the bounding box top otherwise. Check the fit in game with **F6** on Windows.

## Prefab workshop

Open **Build → Prefabs**. Each library card shows a plan of the set. Copies are independent by default. Renaming or removing a library entry leaves existing copies alone.

### Update a row of linked copies

1. Choose **Café terrace**, set **Columns** to 3 and check **Link copies in this project**. Use **Center layout on site** and **Place at X, Y**. The Scene panel marks linked groups with ↔. Search for `linked` to find them.
2. Click a part in one group in Scene and reopen **Prefabs**. Under **Replace models**, pick the original model and search for a replacement in the same category. **Preview replacement** keeps the base height and footprint center. Inspect doors, furniture and clearance before applying.
3. Choose **Review sync**. Compare the fitted plan, the site and the 3D preview. **Update linked copies** applies the selected arrangement to the family, using each copy’s first part as its position and rotation reference. This replaces other local edits. **Ctrl+Z** reverses the update.
4. **Detach copy** keeps the selected group independent. Show and unlock every copy before syncing. If a copy has missing parts, detach it first. Use a new variant when adding or removing parts. Project files preserve links. Exported prefab packs contain reusable placements without project links.

### Join and vary sets

- **New variant** starts a separate draft. **Connection points** lets you name a pivot, set height and outward angle, then click its position on the original plan. Use the point in the placement pivot list or join another set there.
- Under **Nest another set**, choose the two connection points. They face each other by default. Adjust the gap, turn or lift and choose **Join at points**. The child is a snapshot. Changes to its library entry leave the assembly intact. Nest up to eight levels and use **Component** to restrict replacements to one top-level assembly.
- Use **Undo edit** to step back within a draft. Choose **Save to library** or **Export JSON** before closing the app. Drafts are temporary.
- **Randomize each copy** varies X, Y and rotation within the limits you set. Reroll or reuse a layout seed to repeat the editor preview. This setting has no effect on world generation. Check the site for overlap after adding variation.

### Try a six-table terrace

1. Choose **Café terrace**. Drag the 3D preview to orbit, scroll to zoom or double-click to fit. **Plan** shows the dimensions from above. Expand the object count below the preview for a parts list.
2. Set **Columns** to 3 and **Rows** to 2. The two gaps are clear distances in metres between the original footprint boxes. **Turn** rotates the whole array. **Center layout on site** centers all six sets together.
3. In **Site**, click or drag to set the first pivot using the editor grid. Type X and Y for precise coordinates. The original pivot is the primary selection’s location when the prefab was captured. **Center** uses the midpoint of one copy’s bounds. **Lift** adds a vertical offset. **Follow ground per copy** samples the terrain at each pivot while keeping each set rigid. Turn it off to keep the same base elevation across the array.
4. **Place at X, Y** adds 30 objects in one edit. With **Group each copy** enabled, each table and its four chairs form a separate group. **Ctrl+Z** removes the entire array. With grouping off, the original groups are preserved. Owner links between included buildings and furnishings stay inside each copy.
5. Alternatively choose **Place with cursor**. Press **R** for a 45° turn, Shift-click to keep placing, click for the last copy or press Esc to cancel. **Ctrl+C** and **Ctrl+V** copy a selection into placement mode across projects in this editor session. Use the name field and **Save to library** for a permanent local entry.

### Move a library between computers

Try the [Courtyard Sets pack](examples/Courtyard%20Sets.uts-prefabs.json), also included in the Windows ZIP. Open **Build → Prefabs → Import JSON** and choose the file. Start with **Motor court** for a furnished garage and two service bays, **Sidewalk café** for outdoor seating or **Loading yard** for stacked pallets. Turn off **Group each copy** to edit the smaller groups separately.

Select objects before opening **Prefabs** to capture a new set. Search by prefab or part name. **Export JSON** writes the current set and **Export library** writes all saved entries to a portable `.uts-prefabs.json` file. Keep a backup before clearing browser data. **Import JSON** reads one or more packs for this session. Save one entry or choose **Save imports** to keep all of them locally. Identical entries are skipped during bulk save.

You can also import a `.uts-poi.json` project as a set of placements with the site origin as its pivot. Terrain, holes, route plans, test logs and save files stay out of the prefab. Hidden and locked objects become visible and editable. Loot references depend on the destination template. Some original interactive actors only work at their original transforms. Review **Spawn report**, **Validate** and **Check export** after positioning, especially on sloping terrain. The workshop limits a single placement to 2,000 objects.

## Drive and access

Open **Project → Drive & access** for the playability report. In Architect, **Inspect → Drive** opens the path planner directly. Zoom with the wheel, drag empty space to pan and choose **Fit** to reset the view. Hidden and locked placements count. Start with a small site or an extracted area. The planner handles up to 250 m per side, 200 roads and 2,500 placements.

1. Open **Diner Drive Test** and choose **Drive**. Press **Play** or drag the slider to follow the pickup to the middle bay. Turn on **Tow trailer** to compare the gold trailer track against the mint vehicle path. Coral marks samples to inspect. Choose a finding to locate it. **Select in editor** focuses the related placement when available.
2. Choose a path for the rear axle. **Undo**, **Redo** and **Reverse** work within the planner.
   - **Route by road** lets you click a start and destination on the pavement. Connected road pieces turn mint after the first click. The planner picks the shortest connected centerline path, including branches and driveways. It checks joins for gaps and height steps. Press Esc or right-click to cancel. Inspect tight turns and obstacles before driving.
   - **Trace road** follows the selected road and its unambiguous end connections. For a path across the sand, **Clear** the route and click points on the plan. Space the first two points far enough apart to define the starting direction.
   - Drag a point to adjust it, right-click to remove it, or Shift-click near a leg to insert a point. **Edit waypoints** lets you select a point, type X and Y in metres, snap to a road centerline or split the next leg in half. The plan holds up to 100 points.
3. Choose **On foot → Set start** and click the road. Click a destination for an estimated walking route. Green is reachable, amber marks steeper ground, red marks obstacles and gray marks isolated ground. Blue dots suggest entrances. Blue rings show accessible building edges. **Show vehicle clearance instead** checks for a corridor from any site edge using the current vehicle width, 10 cm of margin on each side and a 30% slope limit.
4. Choose **Report** to inspect roads, the vehicle path, walking access, parking, spawners, terrain, export layout and saved starts. Click a gold dot for advice or select a category and filter by text or coordinates. Click the same location again to cycle through overlapping findings. A path warning can take you straight to the corresponding distance in Drive. Scores average the categories with samples. A clear report can still miss obstacles, physics or game-file conflicts. Run **Check export** separately.
5. **Keep plan** stores the route, vehicle choice, trailer option, walking start, pinned destination and parking outlines in the project. Save the project JSON to keep them after closing. **Inspect → Route** shows the plan in the main viewport. A and B mark the start and finish of the drive. W and D mark the walking start and destination. These guides never become actors in the PAK. Extracting a smaller site carries over a drive path only when every point fits.

The chart below **Drive** shows ground height at the rear axle. Blue bands mark turns of 10° or more. The steering cue counts down to the start of each turn. Hover over the chart for a quick check, or click and drag it to inspect a grade, hitch angle or estimated ground clearance. Coral marks samples with warnings. **Next warning** jumps to the start of each problem. **Save report** includes turn directions, radii and distances from the start. **Save CSV** exports measurements along the route, including side slopes and trailer clearance. Coordinates are local to the site, in metres.

Open **Compare all vehicles** to run the same waypoints with all eight vehicles, solo and towing. Clear cells show minimum estimated ground clearance. Other cells show distance to the first warning. If the vehicle center finishes in a saved bay, the planner checks whether the vehicle or trailer extends past the outline. Select any cell to switch the preview to that setup and inspect the warning. Hover for peak grade and hitch angle. When all 16 results are ready, **Save report** includes them. Editing the route invalidates the comparison.

For a tight parking row, select a bay finding in **Report** and choose **Preview** to enlarge the bays for the current vehicle. The preview preserves any larger dimension. Check the aisle and spawners before choosing **Keep edited outline**. Existing objects stay where they are. **Cancel edit** discards the preview.

### Share a playability report

**Report → Save illustrated report** downloads a single HTML file that works offline. Select a numbered pin to read the finding and its suggested fix. Select the number in the table to return to the map. Hide layers for a clearer view or use the browser’s **Print → Save as PDF**. The report includes all findings, even when the editor list is filtered. **Save report** still downloads plain text.

Choose **Add all 16 vehicle setups** to compare each model solo and towing. If you already ran **Compare all vehicles** on this path, both reports include those results automatically. The illustrated report also includes the current route, walking legs, parking checks, spawn locations and F6 starts when present. Review project and start names before sharing. The file contains a rendered plan and measurements and requires no game files.

### Preview a drive in 3D

Choose **3D follow** above the map to follow the vehicle and trailer through the scene. The camera rises over nearby roofs and terrain. Drag to orbit, use the wheel to change distance and choose **Fit** to reset the camera. Switch to **Driver view** to check what a player might see on approach. Drag to look around. Switch back to **Plan** to edit points.

Use **Play** at a quarter to twice normal speed. At 1× the preview travels at 4 m/s. **Pause on warning** stops at each new issue. In either 3D view **Save view** exports a PNG of the camera frame. The preview uses WebGL 2 and simplified vehicle bodies, suspension heights and driver positions. It includes hidden placements and uses the same estimates as the planner. Use F6 for actual driving.

Choose **Save map** on any tab for a 2400 × 1800 PNG of the whole site, including the scale, legend and test settings. In Drive, pause at a tricky turn first. The map includes the current vehicle position. In Parking, proposed changes appear in gold and the scores describe the saved layout.

### Preview a walk

In **On foot**, choose an entrance, spawn marker or parking bay from the destination list, or click the map. The planner estimates distance, ascent, descent and the steepest grade on the route. It favors gentler terrain and checks both sides of a diagonal step for obstacles. Routes to blocked markers can end on nearby clear ground.

Choose **Walk in 3D** or scrub the slider to follow the route at eye level. Drag to look around. The gold line marks the route and mint rings mark visits. **Map** returns to editing. **Swap ends** reverses the visit order and starts at the last clear step. **Pin destination** saves a location with the plan. The route is recalculated when you reopen the planner.

Enable **Route around possible parked vehicles** to see how much walking space is left if every ground-level car and trailer site fills. Car footprints use the vehicle selected in **Drive**. The map and walking previews show estimated parked vehicles. Actual spawns depend on the save and world rules. This check leaves the vehicle approach map and the PAK unchanged.

### Plan a walking tour

1. Choose **Set start**, click the plan, then pick a destination and choose **Add stop**. Up to 12 stops can precede the pinned destination. If you use the automatic start, adding a stop saves the first clear starting cell.
2. Expand **Walking stops**. **Add nearby** visits reachable spawn points, building approaches or parking aisles in order of proximity. Review the numbers and adjust the order with **Earlier** and **Later**. **Return to start** sets the end of a loop.
3. **Shorten walk** tests a different visit order using terrain and obstacle costs. It keeps the start and destination fixed and only changes the order if the measured route gets shorter. **Undo reorder** restores the previous order.
4. Choose **Next stop** to jump to a visit or **Pause at stops** to inspect each one in 3D. If a saved stop becomes blocked, the preview ends before the broken leg. Move or remove the stop to recover the rest of the walk. **Save walk CSV** exports distances, coordinates, heights, grades and visits. The text report lists each leg.
5. Choose **Mark stops for F6** to save a walking start at each visit. The marks retain their positions and headings if the tour changes. **Keep plan** and save the project. On Windows, the main F6 walking start faces the first distinct stop, then the pinned destination if there are no such stops. Follow the route manually in game.

### Save repeatable test starts

Open **Diner Drive Test** and expand **Test starts** under the report. **Before the parking turn** puts a Wrangel and trailer on the approach. **Through the garage gap** points a pedestrian between the garage and the small building.

1. In **Drive**, scrub to a point before a turn or slope. In **On foot**, select a starting point or pause a 3D walk and look toward the spot you want to inspect.
2. Choose **Mark test start here**. Edit the name or heading in degrees and choose **Update**. **Locate** shows the numbered arrow on the map. **Preview** shows the estimated view from that position. Drag to look around and select **Map** to return.
3. Choose **Keep plan** and save the project. Up to 24 starts travel with each project, including projects saved from the browser. They keep their original coordinates when you edit a route. Check the **Test starts** findings after moving buildings or reshaping the ground.
4. On Windows, choose **Test in F6** on the saved start or press **F6** and select it under **Saved test start**. Select a test save and road. Each driving start remembers its model and tow setting. A hitched trailer starts straight behind the vehicle even on a bend. Leave space behind it. Choose **Use regular test settings** to return to standard starts.

The editor saves positions and headings. F6 creates a fresh temporary checkpoint for each run. Vehicle speed, steering and progress from a previous drive are discarded. A saved test start requires a 45 × 60 m desert site without openings. When extracting a site from a larger map, only starts inside the frame are kept.

**Check the first 2 m.** The planner and both reports flag possible obstructions at a saved start and straight ahead. Windows F6 shows a small plan when you use a saved start, a path endpoint or the walking point. The white arrow shows the first 2 m. Change the vehicle or switch between a hitched trailer and one parked 7 m behind to see how the footprint changes. Yellow shows possible parked vehicles or spawn markers. These estimates cannot see vehicles already in your save. Only a vehicle origin outside the site or path points less than 5 cm apart prevent launch in this check.

**Find a clearer position.** For a matching full-site start, select **Review T… in planner** in F6. You can also open **Test starts → Find nearby position** directly. Compare up to five samples within 10 m. The mint outline previews the new position at the same heading. **Use position** moves only the start and marks a previous result for retesting. **Undo move** restores it. Choose **Keep plan** and save the project. If the search finds nothing, try turning the arrow or moving the start manually.

**Try another vehicle at the same spot.** Select a driving start and choose **Compare setups here**. Inspect all eight vehicles solo and towing at the same rear axle and heading. **Add as new start** creates a separate log. **Open T…** selects an existing match. On Windows, changing the vehicle or hitch in F6 also offers **Compare this setup in planner** on a full site. A detached trailer parked 7 m behind is a temporary F6 option.

**Save all test starts as CSV** exports the current plan’s coordinates, headings, vehicles, first 2 m checks, manual results, previous results, dates and notes. Review the notes before sharing. The CSV is a snapshot. Save your project to keep editing the log.

**Adjust a start.** In **Test starts**, choose **Locate**. Drag the selected number to move it, or drag the arrow tip to aim it. The outline shows the estimated vehicle and straight trailer. Coral warns of a possible obstruction. Press Esc during the drag to cancel. For precision, enter X, Y and heading and choose **Update**. Coordinates refer to the rear axle for driving starts. **Undo move** steps back through position and heading edits for that start while the planner stays open.

In **Preview**, drag to look around and choose **Use heading** to face that direction. **Orbit vehicle** lets you inspect the sides and trailer before launching. The models and camera are approximations.

### Track manual playtests

Open **Test starts → Playtest log** to record **Passed** or **Needs work** and a short note for the selected start. **Next to test** skips current passes. On Windows, it is also available in F6. When a matching saved start finishes in a full-site preview, use **Log T… result** in the status bar to return to that start. The shortcut is unavailable for a different vehicle or trailer, an extracted test area or a run with skipped objects.

Choose **Keep plan** and save the project JSON. Both reports include these notes and the UTC date of each recorded result. Review the notes before sharing. **Retest** means the site or start changed since the recorded result. Moving a prop or changing terrain can affect every start. Editing a guide or renaming a start leaves the results current. These are manual records, independent of the automatic estimates. Check again when changing saves, mods or game versions.

### Parking and driveways

On a blank 45 × 60 m desert plane, draw a street down the center. In **Drive**, choose the largest vehicle you want to accommodate. Open **Parking** and set the count and arrangement. The **Fit** button sizes bays for that vehicle, allowing at least 25 cm on each side and 15 cm at each end.

**Find an approach.** Choose a saved parking bay in **Drive**. **Find approach** checks that bay. **Find unmarked bay** compares the whole row and skips spaces with car or trailer markers. In Diner Drive Test, try the first bay and then search the row. The second bay has a clear approach for the Pickup from entry 1. The shorter approach from entry 2 requires a very tight turn.

The planner tries up to six nearby road entrances and up to four road connections per entrance and bay. It follows connected road centerlines and checks a final approach of up to 24 m, which can cross open ground. Suggestions prioritize paths with no sampled warnings, then favor shorter routes and less travel off road. The starting point leaves room behind the rear axle. Try manual waypoints if the search misses a usable entrance.

Choose an alternative from the list, scrub the distance slider and inspect the flagged samples. **Use this path** replaces your current route. **Use path & mark start** also saves the selected vehicle and tow setup at A. **Undo** restores the path and leaves any test start in place. Esc or **Back to Drive** cancels the preview. **Finish in bay** still appends an approach to waypoints you plot yourself.

**Simulate parked vehicles.** In **Drive**, choose a model under **Parked vehicles** to test full body outlines at ground-level car and trailer markers. Gold vehicles show the occupied spaces in 3D. The selected parked model stays fixed when you compare all 16 driving setups. This setting applies to the driving path, driving starts and suggested approaches. The separate option in **On foot** controls walking checks. Both settings simulate possible occupancy. They leave actual game spawns unchanged.

Choose **Find space** to preview a roadside position, then **Next space** to compare alternatives. The search samples both sides of roads and favors the selected road, nearby positions and flatter ground. It checks space for the row and an approach, reserved rows, walking access and the requested spawners. The search is limited to 1,200 candidates, so a manual placement can still work if no suggestion appears. Click beside the street and choose **Face road** to position a row yourself. Leave room on the arrow side for the driveway.

- **Add parking row** keeps an outline in the plan. **Pave pad** adds an unmarked town road surface under the row. **Level pad** grades the terrain to the height at the row center. **Grade driveway** creates a 3.6 m road to the nearest street edge and grades the connecting ground. Leveling and driveway grading require a 45 × 60 m desert plane without openings.
- Under **Bay spawners**, assign a car or trailer to individual bays. **Car + trailer** places markers at opposite ends of the row. Leave at least 4.5 m between them. **All cars** offers alternate spawn sites. World rules still limit eligible vehicles. **Clear new** clears the proposed markers.
- Check the cut and fill estimate and nearby props. Terrain work leaves props in place. **Ctrl+Z** in the editor undoes the entire addition together. Removing an outline later keeps its panels, grading and markers.
- **Edit row** changes the outline and can add markers in empty bays. Existing road panels, terrain, markers, test starts and routes stay in place. Use the main editor to move or remove exported placements.
- In **Drive**, start a path on the aisle side, select the destination row and bay, then choose **Finish in bay**. This adds a forward approach and centers the chosen vehicle in the bay. Use **Undo** to try another bay. A spawn warning means a vehicle might occupy that space in game.
- Choose **Check bays** beside a saved row or expand **Check bay & test exits** in Drive. Select a bay to inspect estimated clearance and marker occupancy. **Mark drive out** saves a solo F6 start in a clear bay facing the aisle. Parallel spaces use the row heading. **Walk from aisle** sets the walking start beside the bay. Pin a destination to face it in F6. **Save report** lists each bay, its aisle coordinates and any issues.

The planner estimates ground-level access from terrain samples, building previews and object bounds. Vehicle wheel positions come from stock components. Body sizes, steering radii, trailer motion and clearance limits are estimates. A vehicle can cross open sand. A road network without an end at the boundary warrants a look. Check actual turns, doors, overhead obstacles and changes of floor in game.

## Test in Game on Windows

If an isolated game test exits with an error or leaves an Unreal crash report, check `%LOCALAPPDATA%\UTS POI Creator\last-failed-test.txt`. The summary includes the mode, time, exit code and export checksum when available. It omits the save, full command line and raw crash dump. A clean exit leaves the last failure intact. For normal launches outside the editor, check `%LOCALAPPDATA%\UnderTheSandREDUX\Saved\Crashes` instead.

[Download the latest Windows x64 release](https://github.com/21baronth/utspoicreator/releases/latest). Extract the ZIP and run **Baron's POI Creator - Under the Sand Edition.exe**.

From version 0.12.0, press **F6** in a local Windows build. The editor uses the current scene, including unsaved edits. It stages a clean game copy with its own profile and leaves the installed PAKs and original saves alone. Allow space for a temporary copy of the game archive when the Windows temp folder is on another drive.

| Mode | What to do |
| --- | --- |
| Flying camera | Open just the POI. Start at the current 3D camera, near the selection, at eye level, overhead or from either side. Pick daylight or low sun. Fly with WASD and look with the mouse. |
| Survival | Choose a stock world and a road. The test starts on foot facing the POI. The temporary copy leaves cars where they were, even if you saved in a vehicle. The editor remembers the checkpoint for this session. Choose the save again to refresh it. |
| Driving test | Choose a vehicle, road, heading and optional small trailer. Start in the driver’s seat with fuel and test equipment. The selected vehicle replaces a matching car and its cargo only in the temporary session. |

To start inside the site, use **On foot → Set start** on clear ground, then **Keep plan & test on foot**. The player faces the pinned destination if present, otherwise the site center. Steer around any obstacles yourself. You can switch back to the roadside in F6 by clearing **Start at the walking point on the plan**. A planned start needs a 45 × 60 m desert plane without openings.

Close the game window with **Alt+F4**, change the scene and press F6 again. Test progress is temporary. Use **Export Playable PAK** to keep a build or test with installed mods.

For other flat plane sizes, **Test in Game** and **Export Playable PAK** open an area picker. Select a landmark first or drag the 45 × 60 m frame. Objects are included by pivot, with red warnings for footprints crossing the edge. Straight roads are trimmed to fit. **Save project copy** downloads the extracted area and keeps the full design open.

With a saved access plan, **Center plan** centers the frame around its guides. Read the count below the map before continuing. A path or parking row crossing the frame turns coral and stays out of the copy. Walking stops transfer together when all stops and saved endpoints fit. Road panels and spawn markers still follow the ordinary placement rules.

### Driving test on Windows

1. From **Drive**, choose **Keep plan & test from start** to carry the model, tow option and first path point into F6. Alternatively press **F6**, then select **Driving test**. Choose a stock test save and a road. Keep using that save to repeat the checkpoint.
2. **Face POI** starts on the approach facing the site. **Along road** and **Opposite direction** follow the local road tangent. **First path point** and **Last path point** start on the planned path facing the adjacent point. Path starts require a 45 × 60 m desert plane without openings. Begin on clear, supported ground. A raised panel without terrain beneath can give an unsafe starting position.
3. Choose **Start hitched** to tow a small trailer or **Park 7 m behind** for manual hitching. Use a test save without an existing trailer for either option. Leave space behind the starting vehicle. The planned path is a guide. You steer in game.
4. Click **Launch driving test**. Press **C** with the default bindings to change camera. Close with **Alt+F4** and reopen F6 for another run. The editor uses an isolated game copy. It keeps the source save and installed mods untouched.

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

## World Architect

On Windows, World Architect, Save Finder and F6 start the game save picker in `%LOCALAPPDATA%\UnderTheSandREDUX\Saved\SaveGames` when available. You can still browse to a backup. In a browser, paste that path into the Windows file picker the first time. Supported browsers remember the last folder used for game saves separately from PAKs.

1. Choose **Project → World Architect → Choose game save**. A saved world opens without a custom PAK. If you already loaded both files, choose **World Architect** inside Save Finder.
2. Choose a tunnel to see its destination biome. **From** switches between your saved position and the map entry. Click any road, shop or numbered POI or use **Destination**. Gold marks the route. Numbers inside circles are PLACE IDs. The # number in the inspector identifies the road slot.
3. **Focus route** fits the selected drive. Distances follow connected chunk centers, spaced 756 m apart. The saved start includes an estimated offset to the nearest center. Tunnel names describe directions at the fork. The game selects the next layout after you cross.
4. Select a POI and open it in Save Finder. Choose a matching custom PAK to queue replacements. The survey reflects the save on disk, before queued edits. **Next map** lists POIs excluded by the save. With a PAK, it estimates the chance of a particular assignment anywhere on the next map assuming an even shuffle, the stock templates and More Places off. It cannot predict the next layout or guarantee that you will pass a particular stop.
5. **Save map** exports the visible route as a PNG. **Save survey** downloads a JSON report including the player position, links between chunks, tunnel destinations and POI history. It cannot be loaded as a game save. Review coordinates before sharing.

In later biomes, uppercase map identifiers resolve against the stock catalog without altering saved names. When no road sample lies within 40–160 m, the editor may suggest an **estimated terrain start**. It checks nearby ground heights, openings and static prop positions. This cannot detect every obstruction. Inspect the area in game. For an F6 vehicle on these roads, use a named drive start or a planned path endpoint.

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
| Prefabs | Build → Prefabs opens the [workshop](#prefab-workshop). Ctrl+C and Ctrl+V reuse a selection across projects. |
| Line | Choose a prop and mark two endpoints. Use zero spacing for contiguous panels or a positive distance for poles. Maximum 500 objects per operation. |
| Interior | Select a building to [plan individual rooms](#interior-designer). Choose Edit in viewport to isolate a floor and adjust the wall cut. Esc closes the plan or exits isolation. |
| Regenerate | Preview generated furniture, indoor loot, clutter, nature or a generated batch. Preview points show replacements in green and removals in coral. Room generation needs upright, unscaled buildings. Earlier project versions have no generation tags, so their objects are treated as manual. |
| Scene | Search by name, group, locked or hidden. Hide and lock affect editing only. Both remain in saved projects and exports. |
| Walk | WASD moves, drag looks around, Shift increases speed, Q/E changes eye height and Esc restores editing. This camera follows terrain without simulating player collisions. |
| Validate | Automatic checks after edits flag missing references, duplicates, boundary and footprint issues. Select an issue to focus it. These estimates do not guarantee in-game compatibility. |
| Recovery | The eight most recent editing sessions are stored locally in IndexedDB when available. Restore a copy from Recovery. Download projects for durable backups. Clearing site data removes local prefabs and recovery copies. |

Run `node tests/edit-tools.cjs` for placement and validation checks and `node tests/spawners.cjs` for marker spacing, loot and progression rules.

### Asset browser and viewport

Architect opens **Buildings**, **Props** and **Spawn points** in the original expandable categories. Try **Props → Furniture & interiors → Shelves, cabinets & lockers**. Counts reflect the current filters. Search temporarily opens matching folders. Clear the search to return to your previous spot.

Choose **Collapse all** to close the folders on the current tab or **Grid** for a flat list. The editor remembers your layout and expanded folders locally. **All**, favorites, recently placed assets and custom collections keep their flat grid.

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

(() => {
  const $ = id => document.getElementById(id);
  const catalog = window.stockCatalog;
  if (!catalog) {
    $("status").textContent = "Asset catalog missing. Run build_catalog.py from this workspace.";
    return;
  }
  const STREET = poiProject.street;
  const roadTypes = poiProject.roadTypes;
  const roadPicker = $("road-type");
  for (const [id, road] of Object.entries(roadTypes)) roadPicker.add(new Option(road.name, id));
  const roadShapes = poiProject.roadShapes;
  function addRoadShapeOptions(picker) {
    for (const [id, name] of Object.entries(roadShapes)) picker.add(new Option(name,id));
  }
  const roadShapePicker = $("road-shape");
  addRoadShapeOptions(roadShapePicker);
  let streetStart = null;
  const byId = new Map(catalog.assets.map(asset => [asset.id, asset]));
  const categories = ["Buildings", "Props", "Spawn points"];
  const normalized = text => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const menus = new Map(categories.map(name => [name, new Map()]));
  const searchableAssets = catalog.assets.map(asset => {
    const {path,aliases} = describePoiAsset(asset);
    const searchText = normalized([asset.name,asset.source,asset.id,asset.group,...path,aliases].join(" "));
    return {asset,path,searchText};
  });
  const glyphs = {Buildings: "▦", Props: "◇", "Spawn points": "⊕"};
  const defaultSize = catalog.presets.find(p => p.name.includes("POI")) || catalog.presets[0];
  let scene = poiProject.create("Untitled POI", defaultSize.width, defaultSize.depth);
  let category = categories[0], active = null, selected = null, dirty = false;
  let browser, drafting, dropPreview=null, spawnFeedback;
  let construction;
  const contacts=new WeakMap();
  const isArchitect=()=>document.body.dataset.layout==="architect";
  const selection=new Set();
  const chosen=()=>scene.objects.filter(o=>selection.has(o.id));
  const primary=()=>scene.objects.find(o=>o.id===selected);
  const house=()=>scene.objects.find(o=>o.id===room);
  let room=null, walking=null, lineMode=null, stamp=null, box=null, surface=false;
  let stories=[],story=0,cut=1;
  const storyLevel=()=>story ? stories[story].level : undefined;
  const storyBase=b=>stories[story].level*poiProject.scaleOf(b)[2];
  const storyCeiling=b=>(stories[story+1]?.level??Infinity)*poiProject.scaleOf(b)[2];
  const roomSection=b=>({id:b.id,bottom:storyBase(b)-.18,top:Math.min(storyCeiling(b)-.15,storyBase(b)+cut)});
  let handleDrag=null, workZ=null;
  let levelSlice=null;
  const activeSlice=()=>in3d && !room && !walking && $("sculpt-bar").hidden ? levelSlice : null;
  let heldYaw = 0;
  const nextYaw = yaw => (((yaw % 360) + 45 + 360) % 360);
  const history = [];
  const future = [];
  let savedScene = JSON.stringify(scene);
  let zoom = 1, cx = 0, cy = 0, hover = null, gesture = null;
  const canvas = $("map"), ctx = canvas.getContext("2d"), canvas3d = $("map3d");
  let view, mapSize, gesture3d = null, fitted2d = false, fitted3d = false;
  try { view = window.createPoi3D(canvas3d, byId, () => { if (in3d) draw(); }); }
  catch (error) { console.warn("3D viewport unavailable", error); }
  let in3d = Boolean(view);
  const viewAppearance = {cutaway:false, textures:true, minutes:720,mirror:false};
  try { viewAppearance.mirror=localStorage.getItem("poi-mirror")==="1"; } catch {}
  $("view-mirror").setAttribute("aria-pressed",String(viewAppearance.mirror));
  $("view-mirror").onclick=()=>{
    if(handleDrag || gesture3d) return;
    viewAppearance.mirror=!viewAppearance.mirror;
    $("view-mirror").setAttribute("aria-pressed",String(viewAppearance.mirror));
    try { localStorage.setItem("poi-mirror",viewAppearance.mirror?"1":"0"); } catch {}
    draw();
  };

  function changeView(use3d) {
    in3d = use3d && Boolean(view);
    canvas.hidden = in3d;
    canvas3d.hidden = !in3d;
    $("cutaway").hidden = !in3d;
    $("view-appearance").hidden = !in3d;
    $("view-toggle").setAttribute("aria-pressed", String(in3d));
    $("view-toggle").textContent = in3d ? "3D view" : "Top view";
    $("view-toggle").disabled = !view;
    if (!view) $("view-toggle").title = "3D needs WebGL 2";
    hover = null;
    $("coords").textContent = "";
    hint();
    if (in3d ? !fitted3d : !fitted2d) fit();
    else draw();
  }

  function node(tag, content, className) {
    const element = document.createElement(tag);
    if (content !== undefined) element.textContent = content;
    if (className) element.className = className;
    return element;
  }
  const status = message => { $("status").textContent = message; };
  function updateUndo() {
    $("undo").disabled = !history.length && !streetStart && !lineMode?.start;
    $("redo").disabled = !future.length || !!streetStart || !!lineMode?.start;
  }
  function snapshot(action) {
    return {scene: structuredClone(scene), selection:[...selection], selected, action};
  }
  function remember(action) {
    queueSave();
    future.length = 0;
    history.push(snapshot(action));
    if (history.length > 100) history.shift();
    updateUndo();
  }
  function undo() {
    if (gesture?.obj || gesture3d?.obj || walking || handleDrag) return;
    if (lineMode?.start) { lineMode.start=null; hint(); draw(); return; }
    if (streetStart) {
      streetStart = null;
      hint();
      draw();
      status("Road start cleared");
      return;
    }
    restoreEdit(history, future, "Undid ");
  }
  function redo() {
    if (gesture?.obj || gesture3d?.obj || walking || handleDrag || streetStart || lineMode?.start) return;
    restoreEdit(future, history, "Redid ");
  }
  function restoreEdit(source, destination, prefix) {
    const previous = source.pop();
    if (!previous) return;
    destination.push(snapshot(previous.action));
    scene = previous.scene;
    queueSave();
    setIds(previous.selection,previous.selected);
    if (room && (!house() || house().hidden || house().asset!==previousShell || house().pitch || house().roll)) leaveRoom();
    dirty = JSON.stringify(scene) !== savedScene;
    updateUndo();
    scenePanel();
    draw();
    status(prefix + previous.action);
  }
  function positionModel(obj,magnetic=true){
    const cfg=construction?.();
    let contact;
    if(magnetic&&cfg?.enabled&&obj.asset!==STREET){
      contact=poiConstruction.magnet(obj,scene.objects.filter(isVisible),byId,cfg.radius,cfg.match);
      if(contact&&inside(contact.obj)){
        obj=contact.obj;
        contacts.set(obj,contact);
        if(!obj.id)obj.z=terrainHeight(obj);
      }
    }
    obj.z=snappedZ(obj);
    return obj;
  }
  function newPlacement(asset,point,yaw){
    return positionModel({asset,...point,z:terrainHeight(point),yaw,scale:1});
  }
  function movePlacement(drag, point) {
    if (point.x === drag.obj.x && point.y === drag.obj.y) return;
    const moving=chosen();
    if (!movable(moving)) return;
    drag.startYaw??=drag.obj.yaw;
    const next=moving.length===1?[positionModel({...drag.obj,...point,yaw:drag.startYaw})]:
      poiEdit.relocate(moving,drag.obj,point);
    if (!Number.isFinite(next[0].z)) return;
    drag.contact=contacts.get(next[0]);
    if (!next.every(inside)) return;
    if (!drag.moved) remember("move");
    drag.moved = true;
    moving.forEach((o,i)=>Object.assign(o,next[i]));
    dirty = true;
  }
  const clamp = (n, min, max) => Math.max(min, Math.min(n, max));
  const inside = ({x, y}) => Math.abs(x) <= scene.plane.width / 2 && Math.abs(y) <= scene.plane.depth / 2;
  function snap(point) {
    const step = Number($("snap").value);
    const round = n => step ? Math.round(n / step) * step : Math.round(n * 100) / 100;
    return {x: clamp(round(point.x), -scene.plane.width / 2, scene.plane.width / 2),
            y: clamp(round(point.y), -scene.plane.depth / 2, scene.plane.depth / 2)};
  }
  const toScreen = (x, y) => [cx + x * zoom, cy + y * zoom];
  const toWorld = (x, y) => ({x: (x - cx) / zoom, y: (y - cy) / zoom});
  // Keep pointer and drag events in the same CSS pixels as the camera projection.
  function position(e) {
    const r=e.currentTarget.getBoundingClientRect();
    return [e.clientX-r.left,e.clientY-r.top];
  }
  let brushPreview=null;
  const terrainScene=()=>brushPreview ? {...scene,sculpt:brushPreview} : scene;
  const stockTile = () => poiSculpt.tile(terrainScene());
  const terrainHeight = ({x,y}) => activeSlice()?.z ?? (workZ<0 ? workZ : poiStock.height(stockTile(),x,y) ?? 0);
  function pickGround(x,y) {
    if(view.elevation())return null;
    const tile = stockTile();
    if (room && house()) return view.pointOnPlane(x,y,house().z+storyBase(house()));
    if (activeSlice()) return view.pointOnPlane(x,y,levelSlice.z);
    if (workZ<0) return view.pointOnPlane(x,y,workZ);
    return tile ? view.pointOnTerrain(tile,x,y) : view.pointOnPlane(x,y);
  }
  const titleOf = obj => obj.asset === STREET ? roadTypes[obj.roadType ?? "street"].name : byId.get(obj.asset)?.name || obj.asset.split(".").pop();
  function roadPoint(point) {
    const end=$("road-join").checked && poiRoads.nearest(scene.objects,point,.85);
    if(end && inside(end))return {x:end.x,y:end.y,z:end.road.drape?terrainHeight(end):end.z,joined:true};
    const p=snap(point);
    if(streetStart && $("road-angle").checked){
      const dx=p.x-streetStart.x,dy=p.y-streetStart.y;
      const angle=Math.round(Math.atan2(dy,dx)*4/Math.PI)*Math.PI/4;
      const u=Math.cos(angle),v=Math.sin(angle);
      const limit=(n,d,size)=>Math.abs(d)<1e-9 ? Infinity : (Math.sign(d)*size/2-n)/d;
      const length=Math.min(dx*u+dy*v,limit(streetStart.x,u,scene.plane.width),limit(streetStart.y,v,scene.plane.depth));
      p.x=clamp(streetStart.x+length*u,-scene.plane.width/2,scene.plane.width/2);
      p.y=clamp(streetStart.y+length*v,-scene.plane.depth/2,scene.plane.depth/2);
    }
    return p;
  }
  function streetBetween(start, end) {
    const dx = end.x-start.x, dy = end.y-start.y;
    const roadType = roadPicker.value, roadShape = roadShapePicker.value;
    const x=(start.x+end.x)/2,y=(start.y+end.y)/2,length=Math.hypot(dx,dy);
    const grade=length && start.joined && end.joined ? (end.z-start.z)*100/length : 0;
    return {asset:STREET,x,y,z:grade?(start.z+end.z)/2:start.z??end.z??terrainHeight({x,y}),scale:1,
      grade,yaw:Math.atan2(dy,dx)*180/Math.PI,length,roadType,roadShape,
      width:$("road-width").checkValidity()?+$("road-width").value:roadTypes[roadType].width};
  }
  function previewPlacement() {
    if (!active || !hover || !inside(hover)) return null;
    const point = active===STREET ? roadPoint(hover) : snap(hover);
    if (active !== STREET) {
      const ghost=newPlacement(active,point,heldYaw);
      return Number.isFinite(ghost.z) ? ghost : null;
    }
    const road = streetBetween(streetStart || point, point);
    $("road-readout").textContent=(point.joined?"End snapped · ":"")+(streetStart ?
      road.length.toFixed(2)+" m · "+road.yaw.toFixed(1)+"° · "+road.grade.toFixed(1)+"% grade":
      "X "+point.x.toFixed(2)+" · Y "+point.y.toFixed(2)+" m");
    return road.length >= .1 ? road : {...road, length: .25, width: .25, roadShape: "straight"};
  }
  function placeAt(point) {
    if (!point || !inside(point)) return;
    const snapped = active===STREET ? roadPoint(point) : snap(point);
    if (active !== STREET) {
      if (room && byId.get(active)?.category==="Buildings") return status("Exit Interior to place buildings");
      const model=newPlacement(active,snapped,heldYaw);
      if (!Number.isFinite(model.z)) return status("Choose a reachable interior floor");
      add(active, {x:model.x,y:model.y}, model);
      return;
    }
    if (!$("road-width").reportValidity())return;
    if (!streetStart) {
      streetStart = snapped;
      hover = point;
      hint();
      draw();
      return;
    }
    const road = streetBetween(streetStart, snapped);
    if (road.length < .1) {
      status("Choose a different endpoint");
      return;
    }
    if(Math.abs(road.grade)>30 || (road.grade && road.roadShape!=="straight"))
      return status("Use a straight road at up to 30% grade or turn off Snap ends.");
    const chain=$("road-chain").checked;
    streetStart = chain?{...snapped,z:road.z+road.grade*road.length/200,joined:true}:null;
    if (!chain)active=null;
    add(STREET, {x: road.x, y: road.y}, road);
    hint();
    draw();
  }
  function assetPreview(asset) {
    const markers = {"Starting positions": "⚑", Vehicles: "⇥", Loot: "◇", Wildlife: "⌁"};
    const glyph = asset.category === "Spawn points" ? markers[asset.group] || "⊕" : glyphs[asset.category];
    const preview = node("span", glyph, "asset-preview");
    preview.setAttribute("aria-hidden", "true");
    const atlas = window.assetPreviews;
    const index = atlas?.indices[asset.id];
    if (index === undefined) {
      const pictures=window.poiWorkshopPictures;
      const data=pictures?.[asset.id] ?? pictures?.[window.poiWorkshopRedirects?.[asset.id]];
      if (data) {
        const image=node("img");
        image.src="data:image/png;base64,"+data;
        image.alt="";
        image.loading="lazy";
        preview.replaceChildren(image);
      }
      return preview;
    }

    if (window.poiThumbnail) {
      const src = window.poiThumbnail(index);
      if (src) {
        const image = node("img");
        image.src = src;
        image.alt = "";
        image.loading = "lazy";
        preview.replaceChildren(image);
      }
      return preview;
    }

    const col = index % atlas.columns;
    const row = Math.floor(index / atlas.columns);
    preview.textContent = "";
    preview.classList.add("rendered");
    preview.style.backgroundSize = (atlas.columns * 100) + "% " + (atlas.rows * 100) + "%";
    preview.style.backgroundPosition = (100 * col / (atlas.columns - 1)) + "% " +
      (atlas.rows > 1 ? 100 * row / (atlas.rows - 1) : 0) + "%";
    return preview;
  }
  function assetButton(asset) {
    const button = node("button", undefined, "asset");
    button.append(assetPreview(asset));
    const label = node("span", asset.name);
    label.append(node("small", asset.source));
    button.append(label);
    button.title = asset.id;
    button.setAttribute("aria-pressed", String(active === asset.id));
    button.onclick = () => {
      drafting?.stop();
      if(view?.elevation())drafting.choose("perspective");
      streetStart = null;
      heldYaw = 0;
      active = active === asset.id ? null : asset.id;
      setIds([]);
      cancelPlacement();
      library();
      scenePanel();
      hint();
      draw();
    };
    return button;
  }
  function library() {
    if (!isArchitect() && category==="All") category=categories[0];
    $("tabs").replaceChildren(...(isArchitect()?["All",...categories]:categories).map(name => {
      const button = node("button", name);
      button.setAttribute("aria-pressed", String(name === category));
      button.onclick = () => {
        if (category === name) return;
        $("dock-filter").value="";
        $("assets").scrollLeft=0;
        category = name;
        if (active !== STREET) active = null;
        if(!isArchitect())$("assets").scrollTop = 0;
        library();
        hint();
        draw();
      };
      return button;
    }));
    const list = $("assets"), scrollTop = list.scrollTop;
    const words = normalized($("search").value).split(" ").filter(Boolean);
    if (isArchitect() && browser) return browser.render(category,words,scrollTop);
    const menu = menus.get(category);
    const root = poiBrowser.grouped(searchableAssets.filter(({asset,searchText})=>
      asset.category===category && words.every(word=>searchText.includes(word))));
    function render(branch, path = []) {
      const rows = [...branch.groups].sort(([a],[b])=>a.localeCompare(b)).map(([label,group], index) => {
        const nextPath = [...path,label], key = JSON.stringify(nextPath);
        const details = node("details",undefined,path.length ? "asset-submenu" : "asset-group");
        const summary = node("summary",label);
        summary.append(node("small",String(group.count)));
        details.open = words.length > 0 || (menu.get(key) ?? (index === 0));
        summary.onclick = () => { if (!words.length) menu.set(key,!details.open); };
        details.append(summary,...render(group,nextPath));
        return details;
      });
      return [...rows,...branch.assets.sort((a,b)=>a.name.localeCompare(b.name) || a.source.localeCompare(b.source)).map(assetButton)];
    }
    function flatCards(branch) {
      return [...branch.assets,...[...branch.groups.values()].flatMap(flatCards)];
    }
    if (document.body.dataset.layout==="canvas") {
      const filter=$("dock-filter"), old=filter.value;
      filter.replaceChildren(new Option("All groups",""));
      for (const [key,group] of [...root.groups].sort(([a],[b])=>a.localeCompare(b)))
        filter.add(new Option(key+" ("+group.count+")",key));
      if (root.groups.has(old)) filter.value=old;
      if (!root.count) { list.replaceChildren(node("p","No matching assets.","empty")); return; }
      const subset=root.groups.get(filter.value)||root;
      list.replaceChildren(...flatCards(subset).sort((a,b)=>a.name.localeCompare(b.name)).map(assetButton));
      return;
    }
    list.replaceChildren(...(root.count ? render(root) : [node("p", "No matching assets in " + category.toLowerCase() + ".", "empty")]));
    list.scrollTop = scrollTop;
  }
  const sceneFolders=new Map();
  function scenePanel() {
    const spawnReport=spawns.scan();
    spawns.update(spawnReport);
    $("title").textContent = scene.name;
    const tile = stockTile();
    $("size").textContent = scene.plane.width + " × " + scene.plane.depth + " m" + (tile ? " · " + tile.name : "");
    const picked=chosen();
    $("count").textContent=selection.size ? selection.size+" / "+scene.objects.length : scene.objects.length+" placed";
    $("arch-empty").hidden=scene.objects.length>0;
    $("group").disabled=selection.size<2 || !movable(picked);
    $("ungroup").disabled=!picked.some(o=>o.group) || picked.some(o=>o.locked);
    $("hide").disabled=$("lock").disabled=!selection.size;
    $("hide").textContent=picked.some(o=>o.hidden) ? "Show" : "Hide";
    $("lock").textContent=picked.some(o=>o.locked) ? "Unlock" : "Lock";
    $("reveal").disabled=!scene.objects.some(o=>o.hidden);
    $("interior").disabled=!room && byId.get(primary()?.asset)?.category!=="Buildings";
    $("interior").title=room?"Exit Interior Designer":"Select a building to design its interior";
    $("line").title="Pick a prop in the library or scene, then mark two endpoints";
    const list=$("objects");
    const scrollTop=list.scrollTop;
    const groups=new Map([...categories,"Roads"].map(label=>[label,new Map()]));
    const groupNames=new Map();
    const query=normalized($("scene-filter").value);
    for (const obj of scene.objects) {
      if ((room && !inRoom(obj)) || !onFloor(obj)) continue;
      if (query && !normalized([titleOf(obj),obj.groupName,obj.kitLink?"linked":"",...(obj.modules??[]),byId.get(obj.asset)?.category,
        obj.hidden?"hidden":"",obj.locked?"locked":""].join(" ")).includes(query)) continue;
      if (obj.group) groupNames.set(obj.group,(obj.kitLink?"↔ ":"▣ ")+(obj.groupName||"Group"));
      const category=obj.group || (obj.asset===STREET ? "Roads" : byId.get(obj.asset)?.category || "Other");
      if (!groups.has(category)) groups.set(category,new Map());
      const models=groups.get(category);
      const name=titleOf(obj);
      if (!models.has(name)) models.set(name,[]);
      models.get(name).push(obj);
    }

    let current;
    function folder(label,key,count,nested=false) {
      const group=node("details",undefined,nested ? "asset-submenu" : "asset-group");
      const summary=node("summary",label);
      summary.append(node("small",String(count)));
      group.append(summary);
      group.open=Boolean(query) || (sceneFolders.get(key) ?? (!nested && scene.objects.length<=12));
      summary.onclick=()=>sceneFolders.set(key,!group.open);
      return group;
    }
    const sections=[];
    for (const [category,models] of groups) {
      if (!models.size) continue;
      const count=[...models.values()].reduce((n,items)=>n+items.length,0);
      const section=folder(groupNames.get(category) || category,category,count);
      sections.push(section);
      for (const [name,items] of [...models].sort(([a],[b])=>a.localeCompare(b,undefined,{numeric:true}))) {
        const repeated=items.length>1;
        const key=JSON.stringify([category,name]);
        const parent=repeated ? folder(name,key,items.length,true) : section;
        if (repeated) section.append(parent);
        items.forEach((obj,index)=>{
          const button=node("button",undefined,"object");
          button.setAttribute("aria-pressed",String(selection.has(obj.id)));
          button.append(node("span",obj.asset===STREET ? "═" : glyphs[category] || "?","glyph"),
            node("span",repeated ? name+" #"+(index+1) : name));
          button.onmouseenter=()=>{button.title="X "+obj.x.toFixed(2)+" · Y "+obj.y.toFixed(2)+" · Z "+obj.z.toFixed(2);};
          if (obj.locked || obj.hidden) button.append(node("small",[obj.hidden?"Hidden":"",obj.locked?"Locked":""].join(" ")));
          button.onclick=e=>pickSelection(obj,e);
          parent.append(button);
          if (obj.id===selected) {
            section.open=parent.open=true;
            sceneFolders.set(category,true);
            if (repeated) sceneFolders.set(key,true);
            current=button;
          }
        });
      }
    }
    list.replaceChildren(...(sections.length ? sections : [node("p",query?"No matching placements.":"Select an asset and click the plane.","empty")]));
    list.scrollTop=scrollTop;
    properties(spawnReport);
    if (current) {
      const row=current.getBoundingClientRect(), box=list.getBoundingClientRect();
      if (row.top<box.top) list.scrollTop+=row.top-box.top;
      else if (row.bottom>box.bottom) list.scrollTop+=row.bottom-box.bottom;
    }
  }
  function positionStep(input) {
    // With no min attribute, the value attribute is the native step base.
    // Anchor the spinner to the current coordinate so off-grid offsets survive.
    input.defaultValue=input.value;
    input.step=Number($("snap").value)||.01;
    input.title="Step "+input.step+" m";
  }
  $("snap").addEventListener("change",()=>{
    for (const field of $("details").querySelectorAll("input[data-position]")) positionStep(field);
    draw();
  });
  function properties(spawnReport) {
    const panel = $("details");
    const obj = scene.objects.find(item => item.id === selected);
    spawnFeedback=null;
    if(panel.dataset.selection!==selected){
      panel.scrollTop=0;
      panel.dataset.selection=selected||"";
    }
    $("arch-properties").textContent=obj?.asset===STREET && selection.size===1?"Road inspector":
      poiSpawn.kind(obj?.asset)&&chosen().every(o=>poiSpawn.kind(o.asset))?"Spawner inspector":"Properties";
    if (!obj) {
      panel.replaceChildren(node("p", "Click to select · Shift-click to add · Shift-drag a box · Alt-click for one group member."));
      return;
    }
    if (selection.size>1 || obj.locked || obj.hidden || room===obj.id) {
      panel.replaceChildren(node("h2",selection.size>1 ? selection.size+" selected" : titleOf(obj)));
      spawnFeedback=spawns.panel(panel,chosen(),spawnReport);
      if (!movable(chosen())) {
        if(spawnFeedback)return;
        panel.append(node("small",room===obj.id ? "Building isolated. Select its contents or exit Interior." : "Show and unlock the selection to edit it."));
        return;
      }
      const actions=node("div",undefined,"actions");
      actions.append(actionButton("Rotate 45°",rotateSelection),actionButton("Duplicate",duplicateSelection),actionButton("Delete",removeSelection));
      panel.append(node("small","Drag to move · R rotates around "+titleOf(obj)),actions);
      return;
    }
    panel.replaceChildren();
    spawnFeedback=spawns.panel(panel,[obj],spawnReport);
    if(!spawnFeedback)panel.append(node("h2", titleOf(obj)), node("small", obj.asset === STREET ? "Road segment" : obj.asset, "path"));
    if(obj.asset===STREET)roadInspector(panel,obj);
    const fields = [
      ["x", "X (m)", -scene.plane.width / 2, scene.plane.width / 2],
      ["y", "Y (m)", -scene.plane.depth / 2, scene.plane.depth / 2],
      ["z", "Z (m)"], ["yaw", obj.asset === STREET ? "Yaw (°)" : "Yaw / Z (°)"]
    ];
    const dimensions = obj.asset === STREET ? [
      ["length", "Length (m)", .1, 150000], ["width", "Width (m)", .1, 150000]
    ] : [
      ["scale", "Scale", .01, 100], ["pitch", "Pitch / Y (°)"], ["roll", "Roll / X (°)"]
    ];
    fields.push(...dimensions);
    if (obj.asset !== STREET && poiProject.isStockPoi(scene.stockTile))
      fields.push(...["X","Y","Z"].map(axis=>["scale"+axis,"Scale "+axis,-100,100]));
    const columns=document.body.dataset.layout==="classic" ? 2 : 3;
    if (columns===3 && obj.asset!==STREET) {
      const order=["x","y","z","roll","pitch","yaw","scaleX","scaleY","scaleZ","scale"];
      fields.sort((a,b)=>order.indexOf(a[0])-order.indexOf(b[0]));
    }
    for (let i = 0; i < fields.length; i += columns) {
      const row = node("div", undefined, "pair");
      for (const [key, title, min, max] of fields.slice(i, i + columns)) {
        const label = node("label", title), input = node("input");
        label.dataset.axis=key;
        input.type = "number";
        input.step = "any";
        input.required = true;
        const fallback = /^scale[XYZ]$/.test(key) ? 1 : 0;
        input.value = obj[key] ?? fallback;
        const coordinate=["x","y","z"].includes(key);
        if (coordinate) {
          input.dataset.position=key;
          positionStep(input);
        } else {
          if (min !== undefined) input.min = min;
          if (max !== undefined) input.max = max;
        }
        input.onchange = () => {
          if (coordinate) {
            positionStep(input);
            if (input.valueAsNumber<min || input.valueAsNumber>max)
              input.setCustomValidity("Coordinate must be between "+min+" and "+max+" m.");
          }
          if (fallback === 1) input.setCustomValidity(input.valueAsNumber === 0 ? "Scale cannot be zero." : "");
          if (!input.checkValidity()) {
            input.reportValidity();
            input.value = obj[key] ?? fallback;
            input.setCustomValidity("");
            if (coordinate) positionStep(input);
            return;
          }
          if ((obj[key] ?? fallback) === input.valueAsNumber) return;
          remember(title.toLowerCase() + " edit");
          obj[key] = input.valueAsNumber;
          dirty = true;
          if(spawnFeedback)spawnFeedback(spawns.scan());
          if(obj.asset===STREET)properties();
          draw();
        };
        label.append(input);
        row.append(label);
      }
      panel.append(row);
    }
    const actions = node("div", undefined, "actions");
    const copy = node("button", "Duplicate"), remove = node("button", "Delete");
    copy.onclick = duplicateSelection;
    remove.onclick = removeSelection;
    if (obj.asset !== STREET && byId.get(obj.asset)?.bounds) {
      const ground=node("button","Rest on ground"), rest=node("button","Rest on");
      const setHeight=(z,action)=>{
        if (z===obj.z) return;
        remember(action);
        obj.z=z;
        dirty=true;
        properties();
        draw();
      };
      ground.onclick=()=>{
        const bounds=poiProject.placementBounds(byId.get(obj.asset).bounds,obj);
        setHeight(Math.round((terrainHeight(obj)-bounds[2][0]/100)*1000)/1000,"ground alignment");
      };
      rest.title="Set the selected object's height onto the highest overlapping support beneath it";
      rest.onclick=()=>{
        const result=poiProject.restOn(obj,scene.objects,byId);
        if (!result) {
          status("No overlapping support beneath "+titleOf(obj));
          return;
        }
        setHeight(result.z,"surface alignment");
        status(titleOf(obj)+" rests on "+titleOf(result.support));
      };
      actions.append(ground, rest);
      if(byId.get(obj.asset).category==="Buildings" && poiSculpt.eligible(scene) && !room && !(workZ<0))
        actions.append(actionButton("Level foundation",()=>openGrade(obj)));
    }
    actions.append(copy, remove);
    panel.append(actions);
  }
  function setIds(ids,focus=ids.at(-1)) {
    selection.clear();
    for (const id of ids) selection.add(id);
    selected=focus??null;
  }
  function select(id,ids=id ? [id] : []) {
    if (active) { active = null; streetStart = null; library(); }
    cancelPlacement();
    setIds(ids,id);
    scenePanel();
    hint();
    draw();
  }
  function add(asset, point, from, action = "placement") {
    const obj = {id: crypto.randomUUID(), asset, ...point, z: from.z, yaw: from.yaw, scale: from.scale};
    if (asset === STREET) Object.assign(obj, {length: from.length, width: from.width, roadType: from.roadType ?? "street", roadShape: from.roadShape ?? "straight", ...(from.drape ? {drape:true} : {}), ...(from.grade?{grade:from.grade}:{})});
    if (asset !== STREET) {
      if (from.pitch !== undefined) obj.pitch=from.pitch;
      if (from.roll !== undefined) obj.roll=from.roll;
      for (const axis of ["scaleX","scaleY","scaleZ"]) if (from[axis] !== undefined) obj[axis]=from[axis];
    }
    remember(action);
    scene.objects.push(obj);
    if (room) obj.owner=room;
    setIds([obj.id]);
    browser?.record(asset);
    dirty = true;
    status(titleOf(obj) + " placed");
    scenePanel();
    draw();
  }
  function removeSelection() {
    if (!selected || !movable(chosen())) return;
    remember("deletion");
    scene.objects=scene.objects.filter(obj=>!selection.has(obj.id));
    for (const obj of scene.objects) if (selection.has(obj.owner)) delete obj.owner;
    dirty = true;
    select(null);
    status("Placement deleted");
  }
  function hint() {
    canvas.style.cursor = canvas3d.style.cursor = active || stamp ? "crosshair" : "default";
    const controls = in3d ? "Right-drag to orbit selection · Shift + right-drag to pan · F to center" :
      "Drag placements to move · Right-drag to pan · Wheel to zoom";
    updateUndo();
    $("street").setAttribute("aria-pressed", String(active === STREET));
    $("road-bar").hidden=active!==STREET;
    $("road-readout").textContent="";
    if (walking) $("hint").textContent="WASD move · Drag to look · Q/E height · Shift faster · Esc to exit";
    else if (stamp) $("hint").textContent=stamp.data.name+" · "+heldYaw+"° · Click to place · Shift to repeat · R to rotate · Esc to cancel";
    else if (lineMode) $("hint").textContent=(lineMode.start ? "Click the end of the line" : "Click the start of the line")+" · R to rotate · Esc to cancel";
    else if (active === STREET) {
      $("hint").textContent = (streetStart ? "Click the end of the road" : "Click the start of the road") + " · Esc to cancel";
    } else {
      $("hint").textContent = active ? "Click to place " + byId.get(active).name + " · R to rotate (" + heldYaw + "°) · Esc to stop" :
        selected ? controls + " · R to rotate selection" : controls;
    }
  }
  function fit() {
    if (in3d) {
      const elevation=view.elevation();
      view.fit(scene.plane);
      if(elevation)view.setElevation(elevation,scene.plane);
      if (["architect","studio","canvas"].includes(document.body.dataset.layout)) view.zoom(-165);
      fitted3d = true;
      draw();
      return;
    }
    fitted2d = true;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    mapSize={width:w,height:h};
    cx = w / 2;
    cy = h / 2;
    zoom = Math.max(.00001, Math.min((w - 84) / scene.plane.width, (h - 84) / scene.plane.depth));
    draw();
  }
  function geometry(obj) {
    const asset = byId.get(obj.asset);
    if (!asset?.bounds) return null;
    return poiProject.placementBounds(asset.bounds,obj).slice(0, 2).map(([lo, hi]) => [lo * zoom / 100, hi * zoom / 100]);
  }
  function paintRoad(obj, chosen) {
    const strips = poiRoads.strips(obj);
    const trace = points => points.forEach(([x,y], i) => i ? ctx.lineTo(x*zoom,y*zoom) : ctx.moveTo(x*zoom,y*zoom));
    ctx.fillStyle = obj.roadType === "dirt" ? "#96724c" : obj.roadType === "town" ? "#555958" : "#444947";
    ctx.beginPath();
    for (const strip of strips) {
      trace(poiRoads.polygon(strip));
      ctx.closePath();
    }
    ctx.fill();
    for (const strip of strips) {
      if (!strip.paint) continue;
      ctx.strokeStyle = chosen ? "#fff0cb" : obj.roadType === "dirt" ? "#785535" : "#8e948b";
      ctx.beginPath();
      trace(poiRoads.path(strip,-1));
      trace(poiRoads.path(strip,1));
      ctx.stroke();
      if ((obj.roadType ?? "street") === "street") {
        ctx.save();
        ctx.strokeStyle = "#e0bc77";
        const dash = Math.max(3, zoom * 2);
        ctx.setLineDash([dash,dash]);
        ctx.beginPath();
        trace(poiRoads.path(strip,0));
        ctx.stroke();
        ctx.restore();
      } else if (obj.roadType === "dirt") {
        ctx.strokeStyle = "#705137";
        ctx.beginPath();
        trace(poiRoads.path(strip,-.48));
        trace(poiRoads.path(strip,.48));
        ctx.stroke();
      }
    }
  }
  function paintPlacement(obj, ghost = false) {
    const asset = byId.get(obj.asset);
    const color = {Buildings: "#c69b68", Props: "#91baa4", "Spawn points": "#8dd3e3"}[asset?.category] || "#c7abce";
    const chosen = selection.has(obj.id);
    ctx.save();
    ctx.translate(...toScreen(obj.x, obj.y));
    ctx.rotate(obj.yaw * Math.PI / 180);
    ctx.globalAlpha = ghost ? .55 : 1;
    const plan=drafting?.blue();
    ctx.fillStyle = plan ? (chosen?"#ffcf6e50":"#bce6ff16") : color + "88";
    ctx.strokeStyle = chosen ? "#fff0cb" : plan?"#bce6ff":color;
    ctx.lineWidth = chosen ? 2 : 1;
    const g = geometry(obj);
    if (obj.asset===STREET && plan) {
      for(const strip of poiRoads.strips(obj)){
        for (const side of [-1,0,1]){
          ctx.setLineDash(side===0?[5,4]:[]);
          ctx.beginPath();
          poiRoads.path(strip,side).forEach(([x,y],i)=>i?ctx.lineTo(x*zoom,y*zoom):ctx.moveTo(x*zoom,y*zoom));
          ctx.stroke();
        }
      }
    } else if (obj.asset === STREET) {
      paintRoad(obj, chosen);
    } else if (g) {
      const [[left, right], [top, bottom]] = g;
      ctx.fillRect(left, top, Math.max(2, right-left), Math.max(2, bottom-top));
      ctx.strokeRect(left, top, Math.max(2, right-left), Math.max(2, bottom-top));
    } else {
      ctx.beginPath();
      ctx.moveTo(9, 0); ctx.lineTo(0, 7); ctx.lineTo(-7, 0); ctx.lineTo(0, -7); ctx.closePath();
      ctx.fill(); ctx.stroke();
    }
    ctx.fillStyle = ctx.strokeStyle;
    ctx.fillRect(-2, -2, 4, 4);
    if (ghost && obj.asset !== STREET && g) {
      const end = Math.max(13, g[0][1] + 7);
      ctx.strokeStyle = "#fff0cb";
      ctx.beginPath();
      ctx.moveTo(0,0); ctx.lineTo(end,0);
      ctx.lineTo(end-5,-3); ctx.moveTo(end,0); ctx.lineTo(end-5,3);
      ctx.stroke();
    }
    ctx.restore();
    if (chosen && !ghost) {
      const [x, y] = toScreen(obj.x, obj.y);
      ctx.font = "11px Segoe UI";
      const label = titleOf(obj);
      const width = ctx.measureText(label).width;
      ctx.fillStyle = "#212722";
      ctx.fillRect(x + 8, y - 24, width + 10, 17);
      ctx.fillStyle = "#fff0cb";
      ctx.fillText(label, x + 13, y - 12);
    }
  }
  function drawAids(objects,ghost) {
    if (!drafting || !isArchitect())return;
    const focus=handleDrag?.preview.get(selected)??(selected?objects.find(o=>o.id===selected):null);
    if(activeSlice())objects=objects.filter(o=>onSlice(o.z));
    drafting.paint({scene,view:in3d?view:null,objects,ghost,
      dimensions:construction?.().dims,contact:contacts.get(ghost??focus)??gesture?.contact??gesture3d?.contact,
      blocked:walking || !$("sculpt-bar").hidden,
      selected:focus,
      clearance:spawns.guides() && selection.size<=1,
      project:p=>in3d?view.project(p):toScreen(p.x,p.y)});
  }
  function draw() {
    $("level-slice").hidden=!in3d || !!room || !!walking || !$("sculpt-bar").hidden;
    if (in3d) {
      const visible={...terrainScene(),contours:!$("sculpt-bar").hidden,workZ:workZ<0 ? workZ : null,objects:scene.objects.filter(isVisible)};
      if (handleDrag) visible.objects=visible.objects.map(o=>handleDrag.preview.get(o.id)??o);
      const ghosts=(walking || handleDrag || view.elevation()) ? [] : previewItems();
      const level=activeSlice();
      view.draw(visible,selection,ghosts,{...viewAppearance,cutaway:!level && (Boolean(room)||viewAppearance.cutaway),
        levelBand:level ? [level.z-.06,level.z+level.height-.06] : null,
        section:room&&house()?roomSection(house()):null});
      drawAids(visible.objects,ghosts[0]);
      window.poiHandleController?.sync?.();
      return;
    }
    const w = canvas.clientWidth, h = canvas.clientHeight, dpr = devicePixelRatio;
    if (!w || !h) return;
    if (canvas.width !== Math.round(w*dpr) || canvas.height !== Math.round(h*dpr)) {
      canvas.width = Math.round(w*dpr);
      canvas.height = Math.round(h*dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const architectPlan=isArchitect();
    const plan=drafting?.blue();
    const light=architectPlan && !plan && document.body.dataset.theme==="light";
    const grid = 10 ** Math.floor(Math.log10(55 / zoom));
    const step = grid * ([1, 2, 5, 10].find(factor => grid * factor * zoom >= 24) || 10);
    ctx.fillStyle = architectPlan ? (light ? "#d6ddd9" : "#102338") : "#161c19";
    ctx.fillRect(0, 0, w, h);
    if (architectPlan) {
      // Extend the plan grid into the margins at the current world scale.
      const unit=step*zoom;
      ctx.strokeStyle=light?"#182f4618":"#acc0ce16";
      ctx.lineWidth=1;
      ctx.beginPath();
      for (let px=cx%unit; px<w; px+=unit) { ctx.moveTo(px,0); ctx.lineTo(px,h); }
      for (let py=cy%unit; py<h; py+=unit) { ctx.moveTo(0,py); ctx.lineTo(w,py); }
      ctx.stroke();
    }
    const {width, depth} = scene.plane;
    const [x, y] = toScreen(-width/2, -depth/2);
    ctx.fillStyle = plan?"#15446a":"#41392b";
    ctx.fillRect(x, y, width*zoom, depth*zoom);
    const tile = stockTile();
    if (!plan && !(workZ<0)) {
      if (tile) poiStock.drawPlan(ctx,tile,x,y,width*zoom,depth*zoom);
      poiTerrain.drawMask(ctx,scene,x,y,width*zoom,depth*zoom);
    }
    if(!$("sculpt-bar").hidden && $("slope-map").checked)poiSculpt.slopes(ctx,terrainScene().sculpt,x,y,zoom);
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, width*zoom, depth*zoom); ctx.clip();
    ctx.strokeStyle = plan?"#bce6ff36":"#e4c39126";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let px = cx + Math.ceil((Math.max(0, x) - cx)/(step*zoom))*step*zoom; px < Math.min(w, x+width*zoom); px += step*zoom) {
      ctx.moveTo(px, y); ctx.lineTo(px, y+depth*zoom);
    }
    for (let py = cy + Math.ceil((Math.max(0, y) - cy)/(step*zoom))*step*zoom; py < Math.min(h, y+depth*zoom); py += step*zoom) {
      ctx.moveTo(x, py); ctx.lineTo(x+width*zoom, py);
    }
    ctx.stroke();
    ctx.strokeStyle = "#e4c39165";
    ctx.beginPath();
    ctx.moveTo(cx, y); ctx.lineTo(cx, y + depth*zoom);
    ctx.moveTo(x, cy); ctx.lineTo(x + width*zoom, cy);
    ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = plan?"#bce6ff":"#a88b62";
    ctx.strokeRect(x, y, width*zoom, depth*zoom);
    for (const obj of scene.objects) if (isVisible(obj) && obj.asset === STREET) paintPlacement(obj);
    for (const obj of scene.objects) if (isVisible(obj) && obj.asset !== STREET && obj.id !== selected) paintPlacement(obj);
    const picked = scene.objects.find(obj => obj.id === selected && obj.asset !== STREET);
    if (picked && isVisible(picked)) paintPlacement(picked);
    const ghosts=previewItems();
    for (const ghost of ghosts) paintPlacement(ghost,true);
    if (architectPlan) {
      ctx.fillStyle=light?"#fff9e9eb":"#182f46eb";
      ctx.fillRect(4,4,104,44);
    }
    ctx.fillStyle = architectPlan ? (light?"#182f46":"#faefce") : "#acb6a6";
    ctx.font = "12px Segoe UI";
    ctx.fillText("+X →   +Y ↓", 12, 21);
    ctx.fillText("Grid " + step + " m", 12, 39);
    drawAids(scene.objects.filter(isVisible),ghosts[0]);
  }
  function hit(x, y) {
    const priority = obj => obj.id === selected ? 2 : obj.asset === STREET ? 0 : 1;
    return scene.objects.filter(pickable).reverse().sort((a, b) => priority(b) - priority(a)).find(obj => {
      const [sx, sy] = toScreen(obj.x, obj.y), dx = x-sx, dy = y-sy;
      const angle = obj.yaw * Math.PI / 180, cos = Math.cos(angle), sin = Math.sin(angle);
      const localX = dx*cos + dy*sin, localY = -dx*sin + dy*cos;
      if (obj.asset === STREET) return poiRoads.contains(obj,localX/zoom,localY/zoom);
      if (Math.hypot(dx, dy) < 9) return true;
      const g = geometry(obj);
      if (!g) return false;
      return localX >= g[0][0] && localX <= g[0][1] && localY >= g[1][0] && localY <= g[1][1];
    });
  }
  canvas.onpointerdown = e => {
    if (![0, 1, 2].includes(e.button)) return;
    const [x, y] = position(e), point = toWorld(x, y);
    if(e.button===0 && drafting.point(x,y,true))return;
    if (e.button !== 0) gesture = {x, y, cx, cy};
    else if (active || stamp || lineMode) {
      placeTool(point,e.shiftKey);
      return;
    } else {
      const obj = drafting.markerAt(x,y)??hit(x, y);
      if ((!obj && e.shiftKey) || (e.shiftKey && obj?.asset===STREET && !e.ctrlKey)) return beginBox(e);
      pickSelection(obj,e,true);
      if (!obj || !selection.has(obj.id) || !movable(chosen())) return;
      gesture = {obj, x, y, origin: {x: obj.x, y: obj.y}};
    }
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = e => {
    const [x, y] = position(e);
    drafting.point(x,y);
    if (gesture?.obj && (gesture.moved || Math.hypot(x-gesture.x, y-gesture.y) >= 3)) {
      movePlacement(gesture, snap({x: gesture.origin.x + (x-gesture.x)/zoom,
                                   y: gesture.origin.y + (y-gesture.y)/zoom}));
    } else if (gesture && !gesture.obj) {
      cx = gesture.cx + x - gesture.x;
      cy = gesture.cy + y - gesture.y;
    }
    hover = toWorld(x, y);
    $("coords").textContent = "X " + hover.x.toFixed(2) + " m  ·  Y " + hover.y.toFixed(2) + " m";
    draw();
  };
  canvas.onlostpointercapture = () => {
    if (gesture?.moved) { properties(); queueSave(); }
    const clear=gesture?.contact;
    gesture = null;
    if(clear)draw();
  };
  canvas.onpointerleave = () => { hover = null; $("coords").textContent = ""; draw(); };
  canvas.oncontextmenu = e => e.preventDefault();
  canvas.addEventListener("wheel", e => {
    e.preventDefault();
    if (gesture) return;
    const [x, y] = position(e), point = toWorld(x, y);
    zoom = clamp(zoom * Math.exp(clamp(-e.deltaY * .0015, -.6, .6)), .00001, 600);
    cx = x - point.x*zoom;
    cy = y - point.y*zoom;
    hover = point;
    draw();
  }, {passive: false});
  function update3dHover(x, y) {
    hover = pickGround(x,y);
    $("coords").textContent = hover ? "X " + hover.x.toFixed(2) + " m  ·  Y " + hover.y.toFixed(2) + " m" : "";
  }
  canvas3d.onpointerdown = e => {
    if (![0, 1, 2].includes(e.button) || gesture3d || handleDrag) return;
    const [x,y] = position(e);
    if (walking) { walking.drag=true; canvas3d.setPointerCapture(e.pointerId); return; }
    if(e.button===0 && drafting.point(x,y,true))return;
    if (e.button === 0 && (active || stamp || lineMode)) {
      placeTool(pickGround(x,y),e.shiftKey);
      return;
    }
    if (e.button === 0) {
      const obj = (activeSlice()?null:drafting.markerAt(x,y))??view.pick(x,y,scene.objects.filter(pickable));
      if ((!obj && e.shiftKey) || (e.shiftKey && obj?.asset===STREET && !e.ctrlKey)) return beginBox(e);
      pickSelection(obj,e,true);
      if (!obj || !selection.has(obj.id) || !movable(chosen())) return;
      const anchor = view.pointOnPlane(x,y,obj.z);
      if (!anchor) return;
      gesture3d = {mode: "move", obj, x, y, anchor, origin: {x: obj.x, y: obj.y}};
    } else {
      gesture3d = {mode: e.shiftKey || e.button === 1 ? "pan" : "orbit", x, y};
    }
    canvas3d.setPointerCapture(e.pointerId);
  };
  canvas3d.onpointermove = e => {
    const [x,y] = position(e);
    drafting.point(x,y);
    if (walking) {
      if (walking.drag) { walking.heading=view.walk(walking.eye,e.movementX,e.movementY); draw(); }
      return;
    }
    const g = gesture3d;
    if (g?.mode === "move") {
      const point = view.pointOnPlane(x,y,g.obj.z);
      if (point && (g.moved || Math.hypot(x-g.x,y-g.y) >= 3)) {
        movePlacement(g, snap({x: g.origin.x + point.x-g.anchor.x, y: g.origin.y + point.y-g.anchor.y}));
      }
    } else if (g) {
      const focus=primary();
      if (g.mode==="orbit") {
        if(view.elevation())drafting.stop();
        view.orbit(x-g.x,y-g.y,focus && isVisible(focus) ? focus : house());
      }
      else view.pan(x-g.x,y-g.y);
      Object.assign(g,{x,y});
    }
    update3dHover(x,y);
    draw();
  };
  canvas3d.onlostpointercapture = () => {
    if (walking) walking.drag=false;
    if (gesture3d?.moved) { properties(); queueSave(); }
    const clear=gesture3d?.contact;
    gesture3d = null;
    if(clear)draw();
  };
  canvas3d.onpointerleave = () => { hover = null; $("coords").textContent = ""; draw(); };
  canvas3d.oncontextmenu = e => e.preventDefault();
  canvas3d.addEventListener("wheel", e => {
    e.preventDefault();
    if (gesture3d || walking || handleDrag) return;
    view.zoom(e.deltaY);
    update3dHover(...position(e));
    draw();
  }, {passive: false});
  canvas3d.addEventListener("webglcontextlost", () => {
    view = null;
    if (walking) { walking=null; showMode(null); }
    $("walk").disabled=true;
    changeView(false);
    status("3D context lost. Reload the editor to restore 3D.");
  });
  const resize = new ResizeObserver(()=>{
    if (!in3d && canvas.clientWidth && canvas.clientHeight) {
      // Keep the same world point centered when resizing the docks in plan view.
      if (document.body.dataset.layout==="architect" && mapSize) {
        cx+=(canvas.clientWidth-mapSize.width)/2;
        cy+=(canvas.clientHeight-mapSize.height)/2;
      }
      mapSize={width:canvas.clientWidth,height:canvas.clientHeight};
    }
    draw();
  });
  resize.observe(canvas);
  resize.observe(canvas3d);

  function reset(project) {
    drafting.reset();
    view?.setElevation(null);
    flushSave();
    session=crypto.randomUUID();
    exitMode();
    sceneFolders.clear();
    $("scene-filter").value="";
    workZ=null;
    $("work-floor").value="";
    resetSlice();
    scene = project;
    clearTimeout(issueTimer); checkScene();
    history.length = 0;
    future.length = 0;
    updateUndo();
    savedScene = JSON.stringify(scene);
    fitted2d = fitted3d = false;
    dirty = false;
    select(null);
    fit();
  }
  const canReplace = () => !dirty || confirm("Discard unsaved changes to this project?");
  const presets = $("preset");
  catalog.presets.forEach((p, i) => presets.add(new Option(p.name + " · " + p.width + " × " + p.depth + " m", i)));
  presets.add(new Option("Custom", "custom"));
  function fillPreset() {
    const p = presets.value === "custom" ? null : catalog.presets[Number(presets.value)];
    if (p) {
      $("width").value = p.width;
      $("depth").value = p.depth;
    }
    $("preset-source").textContent = p ? Object.entries(p.sources).map(([type, count]) => count + " stock " + type + " map(s)").join(" · ") : "";
  }
  presets.onchange = fillPreset;
  for (const id of ["width", "depth"]) $(id).oninput = () => { presets.value = "custom"; fillPreset(); };
  $("new").onclick = () => {
    presets.value = String(catalog.presets.indexOf(defaultSize));
    fillPreset();
    $("plane").showModal();
  };
  $("cancel").onclick = () => $("plane").close();
  $("plane-form").onsubmit = e => {
    e.preventDefault();
    const name = $("project-name").value.trim();
    if (!name) { $("project-name").focus(); return; }
    if (!canReplace()) return;
    reset(poiProject.create(name, $("width").valueAsNumber, $("depth").valueAsNumber));
    savedScene = null;
    dirty = true;
    queueSave();
    $("plane").close();
    status("Empty plane created");
  };
  $("open").onclick = () => $("file").click();
  $("file").onchange = async e => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    try {
      const project = poiProject.parse(await file.text());
      if (!canReplace()) return;
      reset(project);
      if (scene.stockTile && stockTile() && project.objects.length) focusPlacements(project.objects);
      const missing = project.objects.filter(obj => obj.asset !== STREET && !byId.has(obj.asset)).length;
      status(project.stockTile && !stockTile() ? "Project opened · stock tile reference unavailable" :
        missing ? "Project opened · " + missing + " missing asset reference(s)" : "Project opened");
    } catch (error) { status(error.message); }
  };
  window.poiWorkshopProject={
    snapshot:()=>structuredClone(scene),
    height:(ref,x,y)=>poiStock.height(ref ? poiStock.get(ref) : stockTile(),x,y) ?? 0,
    apply:(draft,base)=>{
      if (JSON.stringify(scene)!==base) throw new Error("The main project changed. Export the Workshop copy to keep both versions.");
      const project=poiProject.parse(JSON.stringify(draft));

      if (scene.objects.some(o=>o.locked && !project.objects.some(v=>v.id===o.id && JSON.stringify(v)===JSON.stringify(o))))
        throw Error("Unlock affected items in Scene first.");
      remember("Workshop edits");
      scene.objects=project.objects;
      dirty=true;
      select(null);
      status("Workshop edits applied");
    }
  };
  function downloadProject(project) {
    const url = URL.createObjectURL(new Blob([JSON.stringify(project, null, 2)], {type: "application/json"}));
    const link = node("a");
    link.href = url;
    link.download = (project.name.replace(/[^\p{L}\p{N}_-]+/gu, "-") || "poi") + ".uts-poi.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
  function save() {
    downloadProject(scene);
    savedScene = JSON.stringify(scene);
    dirty = false;
    status("Project download started");
  }
  let browsingPois=false;
  const stockSearch=$("stock-search"), stockBiome=$("stock-biome"), stockKind=$("stock-kind"), stockList=$("stock-list");
  for (const [control,key,label] of [[stockBiome,"biome","All biomes"],[stockKind,"kind","All types"]]) {
    control.add(new Option(label,""));
    for (const value of new Set(poiStock.tiles.map(tile=>tile[key]).sort())) control.add(new Option(value,value));
  }
  function showTilePreview() {
    const tile=poiStock.get(stockList.value), canvas=$("stock-preview"), ctx=canvas.getContext("2d");
    ctx.clearRect(0,0,canvas.width,canvas.height);
    $("stock-use").disabled=!tile;
    if (tile) {
      poiStock.drawPlan(ctx,tile,0,0,canvas.width,canvas.height);
      if (tile.placements) {
        const x=position=>canvas.width*(position/tile.width+.5), y=position=>canvas.height*(position/tile.depth+.5);
        ctx.fillStyle="#e6b473";
        for (const obj of tile.placements) ctx.fillRect(x(obj.x)-1,y(obj.y)-1,2,2);
      }
      const summary=tile.placements ? tile.placements.length+" editable placements" :
        tile.anchors.length+" POI attachment point(s)"+(tile.roads.length ? "" : " · No road spline recorded");
      $("stock-detail").textContent=tile.width+" × "+tile.depth+" m · "+summary;
    } else $("stock-detail").textContent=browsingPois ? "No matching stock POIs." : "No matching stock tiles.";
  }
  function filterTiles() {
    const previous=stockList.value, query=stockSearch.value.trim().toLowerCase();
    const tiles=(browsingPois ? poiStock.pois : poiStock.tiles).filter(tile=>
      (browsingPois || ((!stockBiome.value || stockBiome.value===tile.biome) && (!stockKind.value || stockKind.value===tile.kind))) &&
      (tile.name+" "+tile.biome+" "+tile.kind).toLowerCase().includes(query));
    stockList.replaceChildren(...tiles.map(tile=>new Option(tile.name+" · "+tile.kind,tile.id)));
    if (tiles.some(tile=>tile.id===previous)) stockList.value=previous;
    else stockList.selectedIndex=tiles.length ? 0 : -1;
    showTilePreview();
  }
  $("stock-open").disabled=!poiStock.tiles.length;
  const openStockBrowser=pois=>{
    browsingPois=pois;
    $("stock-heading").textContent=pois ? "Stock POIs" : "Stock tiles";
    $("stock-filters").hidden=pois;
    stockSearch.value="";
    stockSearch.placeholder=pois ? "Search stock POIs…" : "Search stock tiles…";
    stockSearch.setAttribute("aria-label",stockSearch.placeholder);
    stockList.setAttribute("aria-label",pois ? "Stock POI" : "Stock tile");
    $("stock-use").textContent=pois ? "Edit copy" : "Start from tile";
    filterTiles();
    $("stock-dialog").showModal();
  };
  $("stock-open").onclick=()=>openStockBrowser(false);
  $("poi-open").disabled=!poiStock.pois.length;
  $("poi-open").onclick=()=>openStockBrowser(true);
  $("stock-cancel").onclick=()=>$("stock-dialog").close();
  stockSearch.oninput=stockBiome.onchange=stockKind.onchange=filterTiles;
  stockList.onchange=showTilePreview;
  function useStockTile() {
    const tile=poiStock.get(stockList.value);
    if (!tile || !canReplace()) return;
    const project={...poiProject.create(tile.name,tile.width,tile.depth),stockTile:tile.id};
    if (tile.placements) project.objects=tile.placements.map((obj,index)=>({...obj,id:"stock-"+(index+1)}));
    reset(project);
    savedScene=null;
    dirty=true;
    queueSave();
    $("stock-dialog").close();
    status(tile.placements ? "Editable POI copy loaded" : "Stock tile loaded · reference layer");
  }
  $("stock-use").onclick=stockList.ondblclick=useStockTile;
  const generateDialog=$("generate-dialog"), generatorTheme=$("generate-theme"),
    generatorSeed=$("generate-seed"), generatorSpawns=$("generate-spawns"), generatorInteriors=$("generate-interiors"),
    generatorClutter=$("generate-clutter"), generatorDensity=$("generate-density");
  const previewCanvas=$("generate-preview"), previewCtx=previewCanvas.getContext("2d");
  const fitButton=$("generate-fit"), fitStatus=$("generate-fit-status");
  const fitAttempts=32;
  const exhaustedScenarios=new Set();
  let generated=null, fitSearch=null, fitScene="";
  const randomSeed=()=>crypto.getRandomValues(new Uint32Array(1))[0].toString(36).toUpperCase();
  generatorTheme.add(new Option("Random scenario","random"));
  const networkPower=$("generate-power"), networkRail=$("generate-rail"), entrance=$("generate-entrance");
  const specialty=node("optgroup");
  specialty.label="Special sites and networks";
  for(const [id,[title]] of Object.entries(poiInfrastructure.scenarios)) specialty.append(new Option(title,id));
  generatorTheme.append(specialty);
  for(const input of [networkPower,networkRail,entrance]) input.onchange=()=>previewGeneration();
  const scenarioGroups = {
    "Roadside and travel": ["diner","fuel","motel","coach","wayside","station"],
    "Towns and trade": ["hamlet","church","market","flea","caravan","parcel"],
    "Farms and utilities": ["farm","nursery","grain","relay","waterworks","solar"],
    "Workshops and freight": ["garage","salvage","mechanics","freight","maintenance","airfield"],
    "Military and emergency": ["military","militaryBase","camp","medical","relief"]
  };
  for (const [label, ids] of Object.entries(scenarioGroups)) {
    const group = document.createElement("optgroup");
    group.label = label;
    for (const id of ids) group.append(new Option(poiGenerator.themes[id].label,id));
    generatorTheme.append(group);
  }
  generatorTheme.add(new Option("Clutter only","clutter"));
  generatorTheme.add(new Option("Nature & Terrain Clutter","nature"));
  const natureInputs=["nature-min","nature-max","nature-rotate","nature-avoid"].map($);
  const [natureMin,natureMax,natureRotate,natureAvoid]=natureInputs;
  for (const input of natureInputs) input.oninput=()=>previewGeneration();
  function rerollSeed() {
    generatorSeed.value=randomSeed();
    previewGeneration();
  }
  function paintGeneration(result) {
    const w=previewCanvas.width, h=previewCanvas.height, tile=scene.sculpt ? poiSculpt.tile(scene) : poiStock.get(result.stockTile || scene.stockTile);
    previewCtx.fillStyle="#1b211e";
    previewCtx.fillRect(0,0,w,h);
    if (result.error) return;
    const plane=scene.plane;
    const wholeMap=$("generate-view").value==="map";
    const {minX,maxX,minY,maxY}=wholeMap ?
      {minX:-plane.width/2,maxX:plane.width/2,minY:-plane.depth/2,maxY:plane.depth/2} :
      poiGenerator.layoutBounds(result.objects,byId);
    const scale=Math.min((w-26)/(maxX-minX),(h-26)/(maxY-minY));
    const cx=w/2-(minX+maxX)/2*scale, cy=h/2-(minY+maxY)/2*scale;
    const left=cx-plane.width/2*scale, top=cy-plane.depth/2*scale;
    if (tile) poiStock.drawPlan(previewCtx,tile,left,top,plane.width*scale,plane.depth*scale);
    else {
      previewCtx.fillStyle="#4d4131";
      previewCtx.fillRect(left,top,plane.width*scale,plane.depth*scale);
    }
    poiTerrain.drawMask(previewCtx,scene,left,top,plane.width*scale,plane.depth*scale,scene.holes??tile?.holes??[]);
    const polygon=points=>{
      previewCtx.beginPath();
      points.forEach(([x,y],i)=>{
        const p=[cx+x*scale,cy+y*scale];
        if (i) previewCtx.lineTo(...p); else previewCtx.moveTo(...p);
      });
      previewCtx.closePath();
      previewCtx.fill();
    };
    const furnishings=new Set(result.interiorObjects);
    for (const [objects, muted] of [[scene.objects,true],[result.objects,false]]) {
      for (const obj of objects) {
        const asset=byId.get(obj.asset);
        if (obj.network==="power-line") {
          const bounds=asset?.bounds?.[0];
          if(!bounds) continue;
          const yaw=obj.yaw*Math.PI/180, pitch=(obj.pitch||0)*Math.PI/180;
          previewCtx.beginPath();
          for(const offset of bounds) {
            const u=offset*poiProject.scaleOf(obj)[0]/100*Math.cos(pitch)-5.8*Math.sin(pitch);
            previewCtx.lineTo(cx+(obj.x+u*Math.cos(yaw))*scale,cy+(obj.y+u*Math.sin(yaw))*scale);
          }
          previewCtx.strokeStyle=muted?"#777862":"#f0ba59";
          previewCtx.lineWidth=1.2;
          previewCtx.stroke();
        } else if (obj.network==="power" || obj.network==="lighting" || obj.network==="rail") {
          previewCtx.fillStyle=muted ? "#696961" : obj.network==="rail" ? "#9dd1d9" : "#ffe26d";
          if(obj.network!=="rail") {
            previewCtx.beginPath();previewCtx.arc(cx+obj.x*scale,cy+obj.y*scale,2.2,0,Math.PI*2);previewCtx.fill();
          } else polygon(poiGenerator.footprint(obj,byId));
        } else if (obj.asset===STREET) {
          previewCtx.fillStyle=muted ? "#343936" : obj.roadType==="dirt" ? "#98734e" : "#555c58";
          const angle=obj.yaw*Math.PI/180, c=Math.cos(angle), s=Math.sin(angle);
          for (const strip of poiRoads.strips(obj))
            polygon(poiRoads.polygon(strip).map(([x,y])=>[obj.x+c*x-s*y,obj.y+s*x+c*y]));
        } else if (asset?.category==="Spawn points" && !muted) {
          previewCtx.fillStyle="#8ed5cc";
          previewCtx.beginPath();
          previewCtx.arc(cx+obj.x*scale,cy+obj.y*scale,2.6,0,Math.PI*2);
          previewCtx.fill();
        } else {
          previewCtx.fillStyle=muted ? "#767364" : furnishings.has(obj) ? "#4c6358" : asset?.category==="Buildings" ? "#d7a775" : "#a5a78b";
          polygon(poiGenerator.footprint(obj,byId));
        }
      }
    }
    if (wholeMap && Math.max(plane.width,plane.depth)>=180) {
      previewCtx.strokeStyle="#f3cb92";
      previewCtx.lineWidth=1;
      for (const [x,y] of result.centers) {
        previewCtx.beginPath();
        previewCtx.arc(cx+x*scale,cy+y*scale,5,0,Math.PI*2);
        previewCtx.stroke();
      }
    }

  }
  const fields=$("rule-fields");
  const ruleInputs={};
  function field(key,title,values) {
    const label=document.createElement("label");
    const input=document.createElement(typeof values==="object" ? "select" : "input");
    input.id="rule-"+key;
    ruleInputs[key]=input;
    if (typeof values==="object") {
      label.append(title,input);
      for (const [id,name] of Object.entries(values)) input.add(new Option(name,id));
    } else if (typeof values==="number") {
      input.type="range";
      input.value=values;
      const text=document.createElement("span");
      input.oninput=()=>{text.textContent=title+" · "+input.value+"%";};
      input.oninput();
      label.append(text,input);
    } else {
      label.className="checkbox-label";
      input.type="checkbox";
      input.checked=values;
      label.append(input," "+title);
    }
    input.onchange=()=>previewGeneration();
    fields.append(label);
  }
  field("size","Settlement",{auto:"Fit to map",isolated:"Isolated property · 1–3",roadside:"Roadside stop · 2–5",
    hamlet:"Hamlet · 4–8",village:"Village · 8–15",town:"Small town · 15–30",large:"Large settlement · 30–60",industrial:"Industrial complex · 5–20"});
  field("layout","Street layout",{auto:"Adapt to terrain",linear:"Linear",grid:"Grid",organic:"Organic",estate:"Industrial estate"});
  field("condition","Condition",{mixed:"Mixed",recent:"Recently abandoned",abandoned:"Long abandoned",looted:"Looted",
    sand:"Sand engulfed",evacuated:"Evacuated",disaster:"Disaster site",occupied:"Occupied",reclaimed:"Reclaimed",ghost:"Ghost town"});
  field("density","Building density",78);
  field("clutter","Clutter density",70);
  field("abandonment","Abandonment",50);
  field("variety","Asset variety",85);
  field("interior","Interior density",85);
  field("loot","Loot abundance",75);
  for (const [key,title] of Object.entries({mixed:"Complementary districts",continue:"Continue existing streets",
    preserve:"Keep extra space around existing buildings",fences:"Fences and gates",utilities:"Utility infrastructure",
    parking:"Reserve parking and allow car spawns",stories:"Environmental stories",landmark:"Prioritize landmarks",
    validate:"Check entrance frontage",unique:"Avoid adjacent duplicates"})) field(key,title,true);
  const readRules=()=>Object.fromEntries(Object.entries(ruleInputs).map(([key,input])=>[key,
    input.type==="checkbox" ? input.checked : input.type==="range" ? input.valueAsNumber/100 : input.value]));
  function generationOptions(seed) {
    return {scene,assets:byId,power:networkPower.checked,rail:networkRail.checked,entrance:entrance.value,rules:readRules(),theme:generatorTheme.value,seed,spawns:generatorSpawns.checked,
      interiors:generatorInteriors.checked,clutter:generatorClutter.checked,density:generatorDensity.value,
      minScale:natureMin.valueAsNumber,maxScale:natureMax.valueAsNumber,rotate:natureRotate.checked,avoid:natureAvoid.checked};
  }
  function showFitStatus(message) {
    fitStatus.textContent=message;
    fitStatus.hidden=!message;
  }
  const fitKey=()=>JSON.stringify([networkPower.checked,networkRail.checked,entrance.value,generatorTheme.value,generatorDensity.value,readRules(),generatorSpawns.checked,generatorInteriors.checked,generatorClutter.checked,
    ...(generatorTheme.value==="nature" ? [natureMin.value,natureMax.value,natureRotate.checked,natureAvoid.checked] : [])]);
  function updateFitAvailability(message="") {
    const layout=JSON.stringify(scene);
    if (fitScene!==layout) {
      fitScene=layout;
      exhaustedScenarios.clear();
    }
    const reason=poiGenerator.fitBlockReason(scene,generatorTheme.value);
    const exhausted=exhaustedScenarios.has(fitKey());
    fitButton.disabled=Boolean(fitSearch || reason || exhausted);
    showFitStatus(message || (exhausted ? "No new fit found after "+fitAttempts+" seeds for this layout." : ""));
    $("find-best").disabled=fitButton.disabled;
    fitButton.title=reason || (exhausted ? "Change the layout, scenario, or density to search again." : "");
  }
  async function rollSeedToFit(best=false) {
    if (fitButton.disabled) return;
    const options=generationOptions(generatorSeed.value.trim());
    const search=fitSearch={};
    const prefix=randomSeed();
    const tries=best ? 8 : fitAttempts;
    let winner=best && generated?.score!=null ? generated : null;
    $("generate-apply").disabled=true;
    try {
      for (let attempt=1;attempt<=tries;attempt++) {
        updateFitAvailability((best ? "Comparing layouts… " : "Looking for space… ")+attempt+" / "+tries);
        await new Promise(resolve=>setTimeout(resolve,0));
        if (fitSearch!==search || !generateDialog.open) return;
        const seed=prefix+"-"+attempt;
        if (seed===options.seed) continue;
        const result=poiGenerator.generate({...options,seed});
        if (result.error) continue;
        if (best) {
          if (!winner || result.score>winner.score) winner=result;
          continue;
        }
        generatorSeed.value=seed;
        previewGeneration(result,"Found a fit after "+attempt+(attempt===1 ? " seed." : " seeds."));
        return;
      }
      if (winner) {
        generatorSeed.value=winner.seed;
        previewGeneration(winner,"Best fit after checking "+tries+" new seeds.");
      } else if (!best) exhaustedScenarios.add(fitKey());
      else previewGeneration(null,"No fit in this batch. Try Roll seed to fit.");
    } finally {
      if (fitSearch===search) {
        fitSearch=null;
        updateFitAvailability();
        $("generate-apply").disabled=Boolean(generated?.error);
      }
    }
  }
  function previewGeneration(result,fitMessage="") {
    fitSearch=null;
    const theme=generatorTheme.value, nature=theme==="nature", clutterOnly=theme==="clutter" || nature;
    const special=poiInfrastructure.scenarios[theme];
    $("entrance-options").hidden=theme!=="underground";
    for (const control of [generatorSpawns,generatorInteriors,generatorClutter]) {
      control.disabled=clutterOnly || Boolean(special);
      control.parentElement.hidden=Boolean(special);
    }
    $("settlement-rules").hidden=$("find-best").hidden=clutterOnly || Boolean(special);
    generatorDensity.disabled=theme==="clutter" || (theme==="underground" && entrance.value!=="shelter" && !networkPower.checked && !networkRail.checked);
    generatorDensity.querySelector('option[value="standard"]').textContent=nature ? "Normal" : "Standard";
    $("nature-settings").hidden=!nature;
    for (const input of natureInputs) input.disabled=!nature;
    $("generate-apply").textContent=theme==="networks" ? "Place network" : nature ? "Place nature" : clutterOnly ? "Place clutter" : "Place POI";
    const previousSeed=generated?.seed;
    generated=result ?? poiGenerator.generate(generationOptions(generatorSeed.value.trim()));
    if (!generated.error && generated.seed!==previousSeed) exhaustedScenarios.delete(fitKey());
    updateFitAvailability(fitMessage);
    $("generate-description").textContent=special?.[1] || (nature ? "Scatter grasses, shrubs, rocks, and dead trees across the current terrain." : clutterOnly ? "Scatter loose props across the current plane." : poiGenerator.themes[theme]?.description) ||
      (generated.error ? "Choose a scenario from the seed." : generated.theme+" selected from the seed.");
    $("generate-apply").disabled=Boolean(generated.error);
    const details=generated.detail;
    const dimensions=scene.plane.width+" × "+scene.plane.depth+" m";
    $("generate-report").textContent=generated.error || (special ? [dimensions,...generated.notes].join(" / ") : (clutterOnly
      ? [dimensions,generated.clutter.length+(nature ? " nature props" : " clutter props")].join(" · ")
      : [dimensions,generated.centers.length+" / "+generated.target+" sites",
        ...(generated.extended ? [generated.extended+" connected blocks"] : []),
        ...(generated.offHighway ? [generated.offHighway+" off-highway"] : []),details.buildings+" buildings",
        ...(stockTile() ? ["up to "+generated.peakBuildings+" buildings at one site"] : []),
        details.props+" props",
        ...(generatorClutter.checked ? [generated.clutter.length+" clutter props"] : []),
        ...(generatorInteriors.checked ? [generated.interiorObjects.length+" furnishings"] : []),details.spawns+" spawn points",
        ...(generated.interiorSpawns.length ? [generated.interiorSpawns.length+" indoor loot points"] : [])].join(" / "))+(generated.notes?.length ? " / "+generated.notes.join(" / ") : ""));
    $("quality").textContent=generated.score==null ? "" : [
      "Quality "+generated.score+"/100 · "+details.buildings+"/"+generated.goal+" buildings · "+generated.parking+(generated.parking===1 ? " parking bay" : " parking bays"),
      [...new Set(generated.blocks.map(b=>b.theme+" ("+ruleInputs.condition.querySelector('option[value="'+b.condition+'"]').textContent+")"))].join(" · "),
      generated.events.length ? "Scenes · "+[...new Set(generated.events)].slice(0,4).join(", ") : "",
      generated.warnings.join(" · ")].filter(Boolean).join("\n");
    paintGeneration(generated);
    renderSurvey();
  }
  function focusPlacements(objects) {
    const {minX,maxX,minY,maxY}=poiGenerator.layoutBounds(objects,byId);
    const width=Math.max(25,(maxX-minX)*1.3), depth=Math.max(25,(maxY-minY)*1.3);
    if (Math.max(scene.plane.width/width,scene.plane.depth/depth)<3) return;
    const x=(minX+maxX)/2, y=(minY+maxY)/2, z=terrainHeight({x,y});
    if (in3d) view.fit({width,depth},[x,y,z]);
    else {
      zoom=Math.min((canvas.clientWidth-60)/width,(canvas.clientHeight-60)/depth);
      cx=canvas.clientWidth/2-x*zoom;
      cy=canvas.clientHeight/2-y*zoom;
    }
    draw();
  }
  $("generate-open").onclick=()=>{
    rerollSeed();
    generateDialog.showModal();
    renderSurvey();
  };
  $("generate-cancel").onclick=()=>generateDialog.close();
  generateDialog.addEventListener("close",()=>{fitSearch=null;});
  generatorTheme.onchange=()=>{
    if(generatorTheme.value==="networks" && !networkPower.checked && !networkRail.checked)
      networkPower.checked=networkRail.checked=true;
    previewGeneration();
  };
  generatorSeed.oninput=generatorSpawns.onchange=generatorInteriors.onchange=generatorClutter.onchange=generatorDensity.onchange=()=>previewGeneration();
  generatorDensity.onchange=()=>{
    ruleInputs.density.value=generatorDensity.value==="standard" ? 42 : 78;
    ruleInputs.density.oninput();
    previewGeneration();
  };
  fitButton.onclick=()=>rollSeedToFit();
  $("find-best").onclick=()=>rollSeedToFit(true);
  $("generate-reroll").onclick=rerollSeed;
  $("generate-view").onchange=()=>{if (generated) paintGeneration(generated); renderSurvey();};
  $("generate-form").onsubmit=e=>{
    e.preventDefault();
    if (fitSearch || !generated || generated.error) return;
    const objects=tagGeneration(generated);
    remember("generated "+generated.theme);
    if (generated.stockTile) {
      delete scene.sculpt;
      scene.stockTile=generated.stockTile;
      delete scene.holes;
    }
    levelPicker.value="";
    workZ=null;
    resetSlice();
    scene.objects.push(...objects);
    $("scene-filter").value="";
    dirty=true;
    generateDialog.close();
    select(null);
    focusPlacements(objects);
    status(generated.theme+" placed · seed "+generated.seed);
  };
  $("save").onclick = save;
  function setupPlaytest() {
    const api = window.pywebview?.api;
    if (!$("export-pak").hidden || (!window.poiPlaytest && !api?.save_workflow)) return;
    const transport = window.poiPlaytest ?? {
      native: true,
      exportPak: (...args) => api.export_playable_pak(...args),
      async request(action, payload) {
        const result = await api.save_workflow(action, payload);
        if (result.error) throw new Error(result.error);
        return result;
      }
    };
    const useExport = window.setupPoiSave(transport);
    function inspectIssue(id) {
      const object = scene.objects.find(item => item.id === id);
      if (!object) return;
      exitMode();
      drafting.stop();
      resetSlice();
      workZ=null;
      $("work-floor").value="";
      $("scene-filter").value="";
      if(document.body.classList.contains("scene-closed"))$("toggle-scene").click();
      select(id);
      focusItem(object);
      status(titleOf(object) + " selected for review");
    }
    const chooseArea = poiArea.setup(() => scene, primary, byId, downloadProject);
    window.setupPoiExport(transport.exportPak, chooseArea, useExport, inspectIssue, {
      session:()=>session, assets:byId, folder:api?.open_export_folder?()=>api.open_export_folder():null,
      native:!!transport.native,downloadProject
    });
    if (api?.test_in_game) window.setupInspection(api, chooseArea, primary, inspectIssue, status,
      () => in3d && !view.elevation() ? view.gameCamera() : null,
      {assets:byId,canReview:project=>project===scene,review:(index,setup)=>accessPanel.reviewStart(index,setup)});
  }
  setupPlaytest();
  window.addEventListener("pywebviewready", setupPlaytest);
  $("undo").onclick = undo;
  $("redo").onclick = redo;
  $("fit").onclick = fit;
  roadPicker.onchange=()=>{ $("road-width").value=roadTypes[roadPicker.value].width; draw(); };
  roadShapePicker.onchange=draw;
  $("road-bar").oninput=draw;
  $("road-finish").onclick=()=>select(selected);
  $("street").onclick = () => {
    drafting.stop();
    if(view?.elevation())drafting.choose("perspective");
    const wasActive = active === STREET;
    select(null);
    if (wasActive) return;
    active = STREET;
    hint();
    draw();
  };
  $("cutaway").onclick = () => {
    viewAppearance.cutaway = !viewAppearance.cutaway;
    $("cutaway").setAttribute("aria-pressed", String(viewAppearance.cutaway));
    draw();
  };
  $("view-textures").onclick = () => {
    viewAppearance.textures = !viewAppearance.textures;
    $("view-textures").setAttribute("aria-pressed", String(viewAppearance.textures));
    draw();
  };
  $("view-time").oninput = e => {
    const minutes = viewAppearance.minutes = e.target.valueAsNumber;
    const clock = [Math.floor(minutes/60), minutes%60].map(n => String(n).padStart(2,"0")).join(":");
    $("view-clock").textContent = clock;
    e.target.setAttribute("aria-valuetext", clock);
    draw();
  };
  $("view-toggle").onclick = () => {
    drafting.reset();
    view?.setElevation(null);
    changeView(!in3d);
  };
  $("search").oninput = () => { if(!isArchitect())$("assets").scrollTop = 0; library(); };
  document.addEventListener("keydown", e => {
    if (document.querySelector("dialog[open]") || $("bcWorkshop")?.shadowRoot?.querySelector("dialog[open]")) return;
    if (handleDrag) { e.preventDefault(); return; }
    if (isArchitect() && !walking && !e.target.closest("input,select,textarea,[contenteditable=true]") &&
        ((e.key==="Escape" && drafting.measuring()) || (e.key.toLowerCase()==="m" && !e.ctrlKey && !e.metaKey && !e.altKey))) {
      e.preventDefault();if(!e.repeat)drafting.measure();return;
    }
    if (architect.shortcut(e)) return;
    if (menu.open && e.key==="Escape") { menu.open=false; return; }
    if (e.key === "F6" && !$("inspect-game").hidden) {
      e.preventDefault();
      walking?.keys.clear();
      if (!e.repeat) $("inspect-game").click();
      return;
    }
    if (walking) {
      if (e.target.closest("input,textarea,[contenteditable=true]")) return;
      if (e.key==="Escape") exitMode();
      else if (["KeyW","KeyS","KeyA","KeyD","KeyE","KeyQ","ShiftLeft","ShiftRight"].includes(e.code)) {
        e.preventDefault(); walking.keys.add(e.code);
      }
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); save(); return; }
    if (e.key === "Escape") { if (room && !active) exitMode(); select(null); return; }
    if ((e.ctrlKey || e.metaKey) && !e.altKey && ["z", "y"].includes(e.key.toLowerCase())) {
      if (e.target.closest("input:not([type=number]):not(#room-cut),textarea,[contenteditable=true]")) return;
      e.preventDefault();
      if (e.shiftKey || e.key.toLowerCase() === "y") redo();
      else undo();
      return;
    }
    if (e.target.closest("input,select,textarea,[contenteditable=true]")) return;
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && !e.repeat && !gesture && !gesture3d &&
        $("sculpt-bar").hidden && !window.getSelection()?.toString()) {
      if(e.key.toLowerCase()==="c" && primary()){
        e.preventDefault();
        try{
          copiedPrefab=capturePrefab();
          status("Copied "+copiedPrefab.items.length+" to the editor · Ctrl+V to place in any open project");
        }catch(error){status(error.message);}
        return;
      }
      if(e.key.toLowerCase()==="v" && copiedPrefab){
        e.preventDefault();startPrefab(copiedPrefab,poiPrefabs.defaults());return;
      }
    }
    if ((e.ctrlKey || e.metaKey) && ["g","d"].includes(e.key.toLowerCase())) {
      e.preventDefault();
      if (e.key.toLowerCase()==="g") (e.shiftKey ? $("ungroup") : $("group")).click();
      else duplicateSelection();
      return;
    }
    if (e.key.toLowerCase()==="f" && in3d && !e.ctrlKey && !e.metaKey && !e.altKey && primary() && isVisible(primary())) {
      e.preventDefault();
      view.centerOn(primary());
      draw();
      return;
    }
    if (e.key === "Delete") removeSelection();
    if (e.key.toLowerCase() !== "r" || e.repeat || e.ctrlKey || e.metaKey || e.altKey ||
        gesture?.obj || gesture3d?.obj) return;
    if (stamp || lineMode || (active && active !== STREET)) {
      e.preventDefault();
      heldYaw = nextYaw(heldYaw);
      hint();
      draw();
      return;
    }
    const obj = scene.objects.find(item => item.id === selected);
    if (!active && obj) {
      e.preventDefault();
      rotateSelection();
    }
  });
  window.addEventListener("beforeunload", e => {
    if (dirty) { e.preventDefault(); e.returnValue = ""; }
  });
  // Workspace commands share the editor's project, selection and undo stack.
  const tool=$("tool-dialog"), body=$("tool-body");
  function actionButton(label,fn,accent=false) {
    const button=node("button",label,accent?"accent":"");
    button.type="button";
    button.onclick=fn;
    return button;
  }
  function dialog(title,...children) {
    $("tool-title").textContent=title;
    $("tool-message").textContent="";
    body.replaceChildren(...children);
    if (!tool.open) tool.showModal();
  }
  $("tool-close").onclick=()=>tool.close();
  const message=text=>$("tool-message").textContent=text;
  function textField(title,initial,type="text") {
    const row=node("label",title), input=node("input");
    input.type=type;
    input.value=initial;
    row.append(input);
    return {row,input};
  }
  function commit(action,apply,ids=[...selection],focus=ids.at(-1)) {
    remember(action);
    apply();
    dirty=true;
    tool.close();
    select(focus,ids);
    status(action+" · Ctrl+Z to undo");
  }
  const inRoom=o=>{
    if (!room || o.id===room) return true;
    const b=house();
    if (!b || o.asset===STREET || byId.get(o.asset)?.category==="Buildings") return false;
    const z=o.z+poiEdit.bottom(o,byId)-b.z;
    if(z<storyBase(b)-.5||z>=storyCeiling(b)-.25)return false;
    if(o.owner===room)return true;
    const floor=poiEdit.floor(b,byId.get(b.asset),o,storyLevel());
    return Number.isFinite(floor) && o.z<floor+3;
  };
  const onFloor=o=>workZ===null ||
    (workZ===0 ? o.z>=-1.25 : o.z>=workZ-1.25 && o.z<Math.min(-.2,workZ+1.75));
  const isVisible=o=>!o.hidden && inRoom(o) && onFloor(o);
  const levelPicker=$("work-floor");
  const onSlice=z=>!activeSlice() || (z>=levelSlice.z-.06 && z<levelSlice.z+levelSlice.height-.06);
  const structure=$("slice-building"), preset=$("slice-preset");
  const manualOptions=[...preset.options];
  let buildings=[], detected=[];
  let scanTimer, lastLayout="";
  const buildingLayout=()=>JSON.stringify(scene.objects.filter(o=>byId.get(o.asset)?.category==="Buildings")
    .map(o=>[o.id,o.asset,o.hidden,o.x,o.y,o.z,o.yaw,o.pitch,o.roll,o.scale,o.scaleX,o.scaleY,o.scaleZ]));
  function refreshFloors(){
    if(!activeSlice() || handleDrag || gesture3d || buildingLayout()===lastLayout)return;
    scanBuildings(true);
  }
  function scanBuildings(refresh=false){
    lastLayout=buildingLayout();
    const prior=refresh && detected.length ? buildings[Number(structure.value)] : null;
    const floorIndex=Number(preset.value);
    const priorIds=new Set(prior?.parts.map(o=>o.id));
    buildings=[];
    structure.replaceChildren(new Option("Manual levels",""));
    const focus=primary();
    for(const group of poiInteriors.sliceBuildings(scene.objects,byId)){
      const levels=poiInteriors.sliceLevels(group).filter(l=>Math.abs(l.z)<=500 && l.height>=.1 && l.height<=100);
      if(!levels.length)continue;
      const {x,y}=group.parts[0];
      const index=buildings.push({...group,levels})-1;
      structure.add(new Option(group.name+" ("+x.toFixed(1)+", "+y.toFixed(1)+")",String(index)));
    }
    if(refresh){
      const match=buildings.findIndex(g=>g.parts.some(o=>priorIds.has(o.id)));
      if(match<0){
        manualLevels();
        preset.value=levelSlice.height===3 && manualOptions.some(o=>o.value===String(levelSlice.z)) ? String(levelSlice.z) : "custom";
        $("slice-down").disabled=$("slice-up").disabled=false;
        return;
      }
      structure.value=String(match);
      chooseStructure(floorIndex);
      return;
    }
    const preferred=buildings.findIndex(g=>g.parts.some(o=>o===focus || o.id===focus?.owner));
    structure.value=preferred>=0 ? String(preferred) : buildings.length && workZ===null ? "0" : "";
    chooseStructure();
  }
  function manualLevels(){
    detected=[];
    structure.value="";
    preset.replaceChildren(...manualOptions);
    $("slice-note").textContent=buildings.length ? "Manual spacing" : "No covered floors detected. Set levels manually.";
  }
  function chooseStructure(keepIndex=null){
    if(structure.value===""){
      manualLevels();
      return setSlice(levelSlice?.z??workZ??0,levelSlice?.height??3);
    }
    const building=buildings[Number(structure.value)];
    detected=building.levels;
    preset.replaceChildren();
    const below=detected.filter(l=>l.z<-.06).length;
    detected.forEach(({z},i)=>{
      const label=i<below ? "B"+(below-i) : "L"+(i-below+1);
      preset.add(new Option(label+" · "+z+" m",String(i)));
    });
    const target=workZ??0;
    const nearest=detected.reduce((best,l,i)=>Math.abs(l.z-target)<Math.abs(detected[best].z-target)?i:best,0);
    showDetected(keepIndex===null ? nearest : Math.min(keepIndex,detected.length-1),keepIndex!==null);
  }
  function showDetected(i,refresh=false){
    const level=detected[i];
    if(!level)return;
    $("slice-note").textContent="Detected · "+detected.length+" "+(detected.length===1?"floor":"floors")+" · ceiling "+Number((level.z+level.height).toFixed(3))+" m";
    setSlice(level.z,level.height,i,refresh);
  }
  structure.onchange=()=>chooseStructure();
  function resetSlice(){
    buildings=[];detected=[];
    if(levelSlice) view.focusZ(levelSlice.previousZ);
    levelSlice=null;
    $("slice-options").hidden=true;
    $("slice-toggle").setAttribute("aria-expanded","false");
    $("slice-toggle").textContent="Slice levels";
  }
  function setSlice(z,height,index=null,refresh=false){
    if(!Number.isFinite(z)||!Number.isFinite(height)||z< -500||z>500||height<.1||height>100){
      status("Choose a floor from −500 to 500 m and a height from 0.1 to 100 m.");
      return;
    }
    levelPicker.value="";
    workZ=null;
    levelSlice={z,height,previousZ:levelSlice?.previousZ ?? view.targetZ()};
    if(index===null && detected.length)manualLevels();
    preset.value=index!==null ? String(index) : height===3 && manualOptions.some(o=>o.value===String(z)) ? String(z) : "custom";
    $("slice-down").disabled=index===0;
    $("slice-up").disabled=index!==null && index===detected.length-1;
    $("slice-z").value=z;
    $("slice-height").value=height;
    $("slice-toggle").textContent="Slice · "+z+" m";
    $("slice-toggle").setAttribute("aria-expanded","true");
    $("slice-options").hidden=false;
    view.focusZ(z+height/2);
    if(refresh)draw();else select(null);
  }
  $("slice-all").onclick=()=>{resetSlice();draw();};
  $("slice-toggle").onclick=()=>levelSlice ? $("slice-all").click() : scanBuildings();
  preset.onchange=e=>{
    if(detected.length)return showDetected(Number(preset.value));
    if(e.target.value==="custom")return $("slice-z").select();
    setSlice(Number(e.target.value),3);
  };
  for(const id of ["slice-z","slice-height"]) $(id).onchange=()=>setSlice($("slice-z").valueAsNumber,$("slice-height").valueAsNumber);
  for(const step of [-1,1]) $(step<0?"slice-down":"slice-up").onclick=()=>{
    if(detected.length)return showDetected(Number(preset.value)+step);
    const {z,height}=levelSlice;
    setSlice(Number((z+step*height).toFixed(6)),height);
  };
  levelPicker.onchange=()=>{
    let value=levelPicker.value;
    if(value==="custom") {
      const input=prompt("Working elevation in metres (-500 to 0)", workZ ?? -3);
      if (!input?.trim() || !Number.isFinite(Number(input)) || +input>0 || +input< -500) {
        levelPicker.value=workZ===null ? "" : String(workZ);
        return;
      }
      value=String(Number(input));
      if (![...levelPicker.options].some(o=>o.value===value))
        levelPicker.add(new Option(value+" m",value),levelPicker.options.length-1);
      levelPicker.value=value;
    }
    if(room || walking) exitMode();
    resetSlice();
    workZ=value==="" ? null : Number(value);
    select(null);
    status(workZ===null ? "Showing all levels" : "Working floor "+workZ+" m. Choose All levels to see the entire scene.");
  };
  function openGrade(obj,corner=null){
    if(!poiSculpt.eligible(scene) || room || workZ<0)return status("Use an open 45 × 60 m desert plane without openings.");
    const road=obj.asset===STREET;
    const draft=corner?{...scene,objects:[...scene.objects.map(o=>corner.trimmed.find(t=>t.id===o.id)??o),obj]}:scene;
    poiGrading.open(draft,obj,byId,(result,follow)=>commit(corner?"Round corner":road?"Grade road":"Level foundation",()=>{
      const before=stockTile();
      if(result.grid.some(Boolean))scene.sculpt=result.grid;
      else delete scene.sculpt;
      Object.assign(obj,result.placement);
      for(const {other,placement} of result.linked)Object.assign(other,placement);
      if(corner){
        for(const t of corner.trimmed)Object.assign(scene.objects.find(o=>o.id===t.id),t);
        scene.objects.push(obj);
      }
      if(follow){
        const after=stockTile();
        for(const o of scene.objects){
          if(o===obj||o.locked||o.asset===STREET)continue;
          const delta=(poiStock.height(after,o.x,o.y)??0)-(poiStock.height(before,o.x,o.y)??0);
          if(delta)o.z=Math.round((o.z+delta)*10000)/10000;
        }
      }
    },[obj.id]),!!corner);
  }
  function updateRoadInfo(obj){
    const info=$("road-info");
    if(!info)return;
    const ends=poiRoads.ends(obj), tile=stockTile();
    const {above,below}=poiRoads.clearance(obj,tile);
    info.textContent=obj.drape?"Following terrain · Grade before exporting uneven roads.":
      "A "+ends[0].z.toFixed(2)+" m → B "+ends[1].z.toFixed(2)+" m · "+(obj.grade??0).toFixed(1)+"%"+
      (below>.10?" · Buried up to "+below.toFixed(2)+" m":"")+
      (above>.20?" · Above ground up to "+above.toFixed(2)+" m":"");
  }
  function roadInspector(panel,obj){
    const picks=node("div",undefined,"pair"), actions=node("div",undefined,"road-actions");
    for(const [key,title,options] of [["roadType","Surface",roadTypes],["roadShape","Shape",roadShapes]]){
      const label=node("label",title),input=node("select");
      for(const [value,entry] of Object.entries(options))input.add(new Option(entry.name??entry,value));
      input.value=obj[key]??(key==="roadType"?"street":"straight");
      input.onchange=()=>commit("Change road "+title.toLowerCase(),()=>{
        obj[key]=input.value;
        if(key==="roadShape" && input.value!=="straight")delete obj.grade;
      });
      label.append(input);picks.append(label);
    }
    const info=node("small");info.id="road-info";
    panel.append(picks,info,actions);updateRoadInfo(obj);
    const grading=actionButton("Grade road",()=>openGrade(obj),true);
    grading.disabled=!poiSculpt.eligible(scene)||!!room||workZ<0;
    grading.title=grading.disabled?"Requires a 45 × 60 m desert plane without openings":"Preview cut, fill and shoulders";
    actions.append(grading,actionButton(obj.drape?"Fixed height":"Follow terrain",()=>{
      const height=terrainHeight(obj);
      commit("Road surface",()=>{
        obj.drape=!obj.drape;obj.z=obj.drape?0:height;delete obj.grade;
      });
    }));
    if((obj.roadShape??"straight")==="straight" && obj.length>=.2 && poiRoads.split(obj).every(inside))
      actions.append(actionButton("Split in half",()=>{
        const [a,b]=poiRoads.split(obj);b.id=crypto.randomUUID();
        commit("Split road",()=>{Object.assign(obj,a);scene.objects.push(b);},[b.id]);
      }));
    for(const [i,p] of poiRoads.ends(obj).entries()){
      if(!inside(p))continue;
      const corner=poiRoads.corner(scene.objects,obj,i);
      if(corner && !grading.disabled && inside(corner.bend) && corner.trimmed.every(inside)){
        actions.append(actionButton("Round "+String.fromCharCode(65+i),()=>{
          corner.bend.id=crypto.randomUUID();
          openGrade(corner.bend,corner);
        }));
      }
      actions.append(actionButton("Extend "+String.fromCharCode(65+i),()=>{
        if(view?.elevation())drafting.choose("perspective");
        select(null);active=STREET;
        roadPicker.value=obj.roadType??"street";roadShapePicker.value="straight";
        $("road-width").value=obj.width;
        streetStart={...p,z:obj.drape?terrainHeight(p):p.z,joined:true};
        hint();draw();
      }));
    }
  }
  poiSculpt.install({
    scene:()=>scene, status,draw,ready:()=>!walking&&!room&&!(workZ<0),
    clearSelection:()=>select(null),height:terrainHeight,
    point:(x,y)=>in3d?pickGround(x,y):toWorld(x,y),
    project:(x,y)=>in3d?view.project({x,y,z:terrainHeight({x,y})}):toScreen(x,y),
    preview:grid=>{brushPreview=grid;draw()},
    apply:(grid,follow,action)=>commit(action,()=>{
      const before=stockTile();
      if(grid.some(Boolean))scene.sculpt=grid;
      else delete scene.sculpt;
      const after=stockTile();
      if(follow)for(const o of scene.objects){
        if(o.locked||o.drape)continue;
        const delta=(poiStock.height(after,o.x,o.y)??0)-(poiStock.height(before,o.x,o.y)??0);
        if(delta)o.z=Math.round((o.z+delta)*10000)/10000;
      }
    },[])
  });
  $("terrain-open").onclick=()=>{
    if(scene.sculpt)return status("Reset sculpted terrain before painting underground openings.");
    if (!poiTerrain.canPaint(scene))
      return status("Cut terrain on whole-metre planes up to 1024 m or editable stock POIs. Stock world tiles are read-only.");
    poiTerrain.editor(scene,byId,holes=>commit("Terrain openings",()=>{
      if(holes===undefined) delete scene.holes;
      else scene.holes=holes;
    },[]));
  };
  $("terrain-cancel").onclick=()=>$("terrain-dialog").close();
  const pickable=o=>isVisible(o) && !o.locked && o.id!==room;
  const movable=items=>items.length>0 && items.every(pickable);
  function expandIds(items) {
    const groups=new Set(items.map(o=>o.group).filter(Boolean));
    const ids=new Set(items.map(o=>o.id));
    for (const o of scene.objects) if (groups.has(o.group) && inRoom(o)) ids.add(o.id);
    if (!room) for (const o of scene.objects) if (ids.has(o.owner)) ids.add(o.id);
    return [...ids];
  }
  function pickSelection(obj,e,viewport=false) {
    const append=e.ctrlKey || e.metaKey || e.shiftKey;
    if (!obj) { if (!append) select(null); return; }
    const ids=e.altKey ? [obj.id] : expandIds([obj]);
    if (append) {
      const remove=selection.has(obj.id);
      for (const id of ids) remove ? selection.delete(id) : selection.add(id);
      select(remove ? [...selection].at(-1) : obj.id,[...selection]);
    } else if (viewport && obj.owner && selection.has(obj.owner) && !obj.group) {
      // The shell automatically selected its contents. A direct hit now
      // targets the furnishing alone, so dragging it won't move the building.
      select(obj.id);
    } else if (viewport && !e.altKey && selection.has(obj.id)) {
      select(obj.id,[...selection]);
    } else select(obj.id,ids);
  }
  function beginBox(e) {
    const [x,y]=position(e);
    box={canvas:e.currentTarget,x,y};
    e.currentTarget.setPointerCapture(e.pointerId);
    $("marquee").hidden=false;
    boxMove(e);
  }
  function boxMove(e) {
    if (!box) return;
    const [x,y]=position(e);
    Object.assign(box,{left:Math.min(x,box.x),top:Math.min(y,box.y),width:Math.abs(x-box.x),height:Math.abs(y-box.y)});
    for (const key of ["left","top","width","height"]) $("marquee").style[key]=box[key]+"px";
  }
  for (const el of [canvas,canvas3d]) {
    el.addEventListener("pointermove",boxMove);
    el.addEventListener("lostpointercapture",()=>{
      if (!box) return;
      $("marquee").hidden=true;
      const items=scene.objects.filter(o=>{
        if (!pickable(o)) return false;
        const p=in3d ? view.project(o) : toScreen(o.x,o.y);
        return p && p[0]>=box.left && p[0]<=box.left+box.width && p[1]>=box.top && p[1]<=box.top+box.height;
      });
      box=null;
      const ids=[...new Set([...selection,...expandIds(items)])];
      select(ids.at(-1),ids);
    });
  }
  // A handle drag renders transient transforms. Save, history and recovery
  // continue to see the last committed scene until the pointer is released.
  window.poiHandleController={
    anchor() {
      if (!in3d || !view || walking || stamp || !selected) return null;
      const obj=handleDrag?.preview.get(selected) ?? primary();
      if (!obj || !movable(chosen())) return null;
      const screen=view.project(view.handleCenter(obj));
      if (!screen) return null;
      return {screen,elevation:view.elevation(),name:selection.size>1 ? selection.size+" selected" : titleOf(obj),
        scale:selection.size===1 && obj.asset!==STREET};
    },
    begin(key,x,y) {
      if (!view || gesture3d || handleDrag || walking || stamp || !selected) return false;
      const items=chosen(), obj=primary();
      if (!obj || !movable(items) || (key==="scale" && (items.length>1 || obj.asset===STREET))) return false;
      const plane=view.handleCenter(obj).z;
      const start=view.elevation() ? view.elevationPoint(x,y) : view.pointOnPlane(x,y,plane);
      if (key==="center" && !start) return false;
      handleDrag={key,obj,items,plane,start,axes:view.handleAxes(),preview:new Map()};
      return true;
    },
    move(x,y,amount,fine) {
      const d=handleDrag;
      if (!d || !view) return;
      const {key,obj,items}=d;
      let next;
      if (key==="center" && view.elevation()) {
        // Snap the displacement in the visible plane, preserving depth and existing offsets.
        const p=view.elevationPoint(x,y), step=fine ? .01 : Number($("snap").value)||.01;
        const delta=axis=>Math.round((p[axis]-d.start[axis])*(fine ? .1 : 1)/step)*step;
        const dx=delta("x"),dy=delta("y"),dz=delta("z");
        next=items.map(o=>({...o,x:o.x+dx,y:o.y+dy,z:o.z+dz}));
      } else if (key==="center") {
        const p=view.pointOnPlane(x,y,d.plane);
        if (!p) return;
        const dx=p.x-d.start.x, dy=p.y-d.start.y;
        const point=fine ? {x:obj.x+dx*.1,y:obj.y+dy*.1} : snap({x:obj.x+dx,y:obj.y+dy});
        next=items.length===1?[positionModel({...obj,...point},!fine)]:poiEdit.relocate(items,obj,point);
        if (!Number.isFinite(next[0].z)) return;
      } else if (key==="scale") {
        next=[{...obj,scale:clamp(obj.scale+amount,.01,100)}];
      } else if (key==="yaw") {
        next=poiEdit.relocate(items,obj,obj,amount*d.axes.yaw);
      } else {
        const [dx,dy,dz]=d.axes[key];
        next=items.map(o=>({...o,x:o.x+dx*amount,y:o.y+dy*amount,z:o.z+dz*amount}));
      }
      if (!next.every(inside)) return;
      d.preview=new Map(next.map(o=>[o.id,o]));
      const activeObj=d.preview.get(obj.id);
      for (const field of $("details").querySelectorAll("label[data-axis] input")) {
        const axis=field.parentElement.dataset.axis;
        if (["x","y","z","scale","yaw"].includes(axis)) field.value=String(+activeObj[axis].toFixed(5));
      }
      draw();
      if(key==="x" || key==="y") return (key==="x" ? "View X " : "View Y ")+amount.toFixed(2)+" m";
      return key==="center" ? "X "+activeObj.x.toFixed(2)+" · Y "+activeObj.y.toFixed(2)+" · Z "+activeObj.z.toFixed(2)+" m" :
        key.toUpperCase()+" "+activeObj[key].toFixed(2)+(key==="yaw" ? "°" : key==="scale" ? "×" : " m");
    },
    end(cancel) {
      const d=handleDrag;
      if (!d) return;
      handleDrag=null;
      if (!cancel && d.preview.size && primary()===d.obj && movable(d.items) &&
          d.items.every(o=>selection.has(o.id)) && d.items.some(o=>
            ["x","y","z","yaw","scale"].some(k=>Math.abs(o[k]-d.preview.get(o.id)[k])>1e-8))) {
        remember(d.key==="center" ? "move" : d.key+" adjustment");
        for (const o of d.items) Object.assign(o,d.preview.get(o.id));
        dirty=true;
      }
      properties();
      draw();
    }
  };
  function rotateSelection() {
    const items=chosen();
    if (!movable(items)) return;
    const rotated=poiEdit.relocate(items,primary(),primary(),45);
    if (!rotated.every(inside)) return status("Rotation would leave the plane");
    commit("Rotation",()=>items.forEach((o,i)=>Object.assign(o,rotated[i])),[...selection],selected);
  }
  function insert(items,action) {
    if (!items.length || !items.every(inside)) return status("Placement outside the plane");
    const ids=items.map(o=>o.id);
    commit(action,()=>scene.objects.push(...items),ids,ids[0]);
  }
  function duplicateSelection() {
    const items=chosen();
    if (!movable(items)) return;
    const pivot=primary(), offset=Math.max(1,+$("snap").value);
    const dest=snap({x:pivot.x+(pivot.x+offset>scene.plane.width/2 ? -offset : offset),
      y:pivot.y+(pivot.y+offset>scene.plane.depth/2 ? -offset : offset)});
    const clones=poiEdit.clone(poiEdit.relocate(items,pivot,dest));
    if (room) for (const item of clones) {
      item.owner=room;
      item.z=snappedZ(item);
      if (!Number.isFinite(item.z)) return status("No reachable floor at the duplicate position");
    }
    insert(clones,"Duplicate");
  }
  $("all").onclick=()=>{
    const ids=scene.objects.filter(pickable).map(o=>o.id);
    select(ids.at(-1),ids);
  };
  $("group").onclick=()=>{
    const items=chosen(), group=crypto.randomUUID();
    const {row,input}=textField("Group name","Group "+(new Set(scene.objects.map(o=>o.group).filter(Boolean)).size+1));
    input.maxLength=60;
    dialog("Group "+items.length+" objects",row,actionButton("Create group",()=>{
      if (!input.value.trim()) return message("Enter a group name.");
      commit("Group objects",()=>items.forEach(o=>{delete o.kitLink;Object.assign(o,{group,groupName:input.value.trim()});}));
    },true));
  };
  $("ungroup").onclick=()=>commit("Ungroup",()=>chosen().forEach(o=>{delete o.group;delete o.groupName;delete o.kitLink;}),[]);
  for (const [key,flag] of [["hide","hidden"],["lock","locked"]]) $(key).onclick=()=>{
    const items=chosen(), value=!items.some(o=>o[flag]);
    if (room && items.some(o=>o.id===room)) return status("Exit Interior before changing the building");
    commit($(key).textContent,()=>items.forEach(o=>{o[flag]=value;}));
  };
  $("reveal").onclick=()=>commit("Show all",()=>scene.objects.forEach(o=>{delete o.hidden;}));
  $("surface").onclick=()=>{
    surface=!surface;
    $("surface").setAttribute("aria-pressed",String(surface));
    draw();
  };
  function snappedZ(obj) {
    const building=house();
    const floor=building ? poiEdit.floor(building,byId.get(building.asset),obj,storyLevel()) : terrainHeight(obj);
    if (building && !Number.isFinite(floor)) return;
    if (!surface && !building) return obj.z;
    if (obj.asset===STREET) return obj.z;
    const z=floor-poiEdit.bottom(obj,byId);
    const support=surface && poiProject.restOn(obj,scene.objects.filter(pickableSurface),byId);
    return support && onSlice(support.z) ? Math.max(z,support.z) : z;
  }
  const pickableSurface=o=>isVisible(o) && o.id!==room && onSlice(o.z);
  function cancelPlacement() {
    lineMode=stamp=null;
    $("line").setAttribute("aria-pressed","false");
  }
  function batchAt(point) {
    if (stamp) return stampBatches(point).flat().map((o,i)=>({...o,id:stamp.prefix+i}));
    if (lineMode?.start) return poiEdit.line(lineMode.asset,lineMode.start,point,lineMode.spacing,heldYaw,terrainHeight);
    return [];
  }
  function previewItems() {
    if (dropPreview) return [dropPreview];
    if ((stamp || lineMode?.start) && hover && inside(hover)) {
      try { return batchAt(snap(hover)); } catch { return []; }
    }
    const ghost=previewPlacement();
    return ghost ? [ghost] : [];
  }
  function placeTool(point,repeat=false) {
    if (!point || !inside(point)) return;
    if (!stamp && !lineMode) return placeAt(point);
    if (lineMode && !lineMode.start) {
      lineMode.start=snap(point); hint(); draw(); return;
    }
    try {
      if(stamp){
        const prior=stamp;
        const batches=stampBatches(snap(point));
        const items=poiPrefabs.copies(prior.data,batches,prior.opts.group,prior.opts.family);
        if(!items.every(inside))return status("Move the preview inward · At least one origin is outside the plane");
        insert(items,"Place "+prior.data.name);
        if(repeat){stamp=prior;hint();draw();}
        return;
      }
      const items=batchAt(snap(point));
      if (!items.length) return status("Choose a different endpoint");
      const name=lineMode.asset.name+" line";
      insert(poiEdit.clone(items,name),"Place "+name);
    } catch (error) { status(error.message); }
  }
  $("line").onclick=()=>{
    if (lineMode) {select(null);return;}
    const asset=byId.get(active || primary()?.asset);
    if (!asset?.bounds || asset.category!=="Props") return status("Select a fence, utility pole or other prop first");
    const {row,input}=textField("Spacing in metres · 0 joins panels edge to edge",/fence|wall|barrier/i.test(asset.name)?0:6,"number");
    input.step=".01"; input.min=0;
    dialog("Line · "+asset.name,row,node("small","Mark two ends on the map. R adjusts the heading. The preview follows terrain."),
      actionButton("Mark endpoints",()=>{
        if (!Number.isFinite(input.valueAsNumber) || input.valueAsNumber<0) return message("Enter a nonnegative spacing.");
        tool.close(); select(null); active=asset.id; heldYaw=0;
        lineMode={asset,spacing:input.valueAsNumber};
        $("line").setAttribute("aria-pressed","true");
        hint(); draw();
      },true));
  };

  // Recovery slots are separate for every editing session. Never overwrite a
  // previous file or store archive data in this database.
  let saveTimer, issueTimer, session=crypto.randomUUID(), database;
  function storage() {
    if (!database) database=new Promise((resolve,reject)=>{
      const request=indexedDB.open("barons-poi-editor",1);
      request.onupgradeneeded=()=>{
        for (const name of ["prefabs","recovery"]) request.result.createObjectStore(name,{keyPath:"id"});
      };
      request.onerror=()=>reject(request.error);
      request.onsuccess=()=>resolve(request.result);
    });
    return database;
  }
  async function storeData(store,command,...args) {
    const db=await storage();
    return new Promise((resolve,reject)=>{
      const transaction=db.transaction(store,command==="getAll" ? "readonly" : "readwrite");
      const request=transaction.objectStore(store)[command](...args);
      transaction.oncomplete=()=>resolve(request.result);
      transaction.onabort=()=>reject(transaction.error);
    });
  }
  function queueSave() {
    clearTimeout(scanTimer);
    if(activeSlice())scanTimer=setTimeout(refreshFloors,250);
    clearTimeout(saveTimer);
    clearTimeout(issueTimer);
    saveTimer=setTimeout(flushSave,650);
    issueTimer=setTimeout(checkScene,350);
  }
  async function flushSave() {
    if (!saveTimer) return;
    clearTimeout(saveTimer); saveTimer=null;
    const data={id:session,at:Date.now(),scene:structuredClone(scene)};
    try {
      await storeData("recovery","put",data);
      const slots=await storeData("recovery","getAll");
      for (const old of slots.sort((a,b)=>b.at-a.at).slice(8)) await storeData("recovery","delete",old.id);
      $("recover").title="Locally saved "+new Date(data.at).toLocaleTimeString();
      $("recover").textContent="Recovery · "+Math.min(8,slots.length);
      $("recover").classList.remove("failed");
    } catch {
      $("recover").classList.add("failed");
      status("Autosave unavailable. Save a project file.");
    }
  }
  document.addEventListener("visibilitychange",()=>{ if (document.hidden) flushSave(); });
  window.addEventListener("pagehide",flushSave);
  $("recover").onclick=async()=>{
    dialog("Recovery",node("p","Eight recent sessions are kept in this browser. Save a project file for a permanent copy."));
    try {
      await flushSave();
      const records=await storeData("recovery","getAll");
      if (!records.length) return message("No local copies yet.");
      for (const record of records.sort((a,b)=>b.at-a.at)) {
        const row=node("div",undefined,"tool-row");
        const description=node("span",record.scene.name);
        description.append(node("small",new Date(record.at).toLocaleString()+" · "+record.scene.objects.length+" objects"));
        row.append(description,actionButton("Restore",()=>{
          try {
            const project=poiProject.parse(JSON.stringify(record.scene));
            if (!canReplace()) return;
            tool.close(); reset(project); savedScene=null; dirty=true;
            status("Recovered local copy · Save project to keep it");
          } catch (error) { message(error.message); }
        }));
        body.append(row);
      }
    } catch { message("Local storage unavailable."); }
  };
  let copiedPrefab=null;
  function capturePrefab(){
    const obj=primary();
    if(!obj)return null;
    const items=chosen();
    if(obj.kitLink&&items.every(o=>o.group===obj.group&&o.kitLink?.family===obj.kitLink.family))
      items.sort((a,b)=>a.kitLink.slot-b.kitLink.slot);
    return poiPrefabs.capture(scene,items,obj,obj.groupName||titleOf(obj),terrainHeight);
  }
  function stampBatches(point){
    return poiPrefabs.layout(stamp.data,stamp.box,{...stamp.opts,yaw:heldYaw},point,terrainHeight);
  }
  function startPrefab(data,opts){
    const info=poiPrefabs.describe(data,byId);
    if(info.missing.length)return status("Missing assets · "+info.missing.join(", "));
    drafting.stop();if(view?.elevation())drafting.choose("perspective");
    exitMode();select(null);
    stamp={data,opts,box:info.box,prefix:crypto.randomUUID()+"-"};heldYaw=opts.yaw;hint();draw();
  }
  const prefabPanel=setupPrefabPanel({
    scene:()=>scene,assets:byId,selection:capturePrefab,height:terrainHeight,snap,
    selected:chosen,
    update(changes,label){
      if([...changes.values()].some(o=>!inside(o)))throw Error("A linked part would be outside the site.");
      commit(label,()=>{scene.objects=scene.objects.map(o=>changes.get(o.id)??o);},[...selection],selected);
    },
    store:(command,...args)=>storeData("prefabs",command,...args),
    async keep(entries){
      const db=await storage();
      return new Promise((resolve,reject)=>{
        const tx=db.transaction("prefabs","readwrite");
        tx.oncomplete=()=>resolve();
        tx.onabort=()=>reject(tx.error);
        for(const entry of entries)tx.objectStore("prefabs").add(entry);
      });
    },
    cursor:startPrefab,insert:(items,label)=>{exitMode();insert(items,label);}
  });
  $("prefabs").onclick=()=>{
    if(!$("sculpt-bar").hidden||gesture||gesture3d||handleDrag)return status("Finish the active edit before opening Prefabs");
    prefabPanel.open();
  };
  function checkScene() {
    const issues=poiEdit.validate(scene,byId);
    const report=spawns.scan();
    spawns.update(report);
    for(const row of report.rows)for(const message of row.issues)
      issues.push({id:row.o.id,message:"Spawner · "+message,level:"Review"});
    drafting?.issues(issues);
    if(isArchitect() && $("conflicts").getAttribute("aria-pressed")==="true") draw();
    $("issues").textContent=issues.length ? "Review · "+issues.length : "Validate";
    $("issues").title=issues.length+" potential issues";
    $("issues").classList.toggle("warning",issues.length>0);
    return issues;
  }
  function focusItem(o) {
    const [w,d]=byId.get(o.asset)?.bounds?.map(([a,b])=>(b-a)/100) || [o.length||3,o.width||3];
    const span=Math.max(6,w,d)*1.25;
    if (in3d) view.fit({width:span,depth:span},[o.x,o.y,o.z]);
    else {
      zoom=Math.min(canvas.clientWidth,canvas.clientHeight)/span;
      cx=canvas.clientWidth/2-o.x*zoom; cy=canvas.clientHeight/2-o.y*zoom;
    }
    draw();
  }
  $("issues").onclick=()=>{
    const issues=checkScene();
    dialog("Project checks · "+issues.length,node("p","Checks include missing assets, duplicates, boundaries, buried props, spawner spacing and building overlaps. Flat maps also check elevated props and isolated roads. Footprint checks are estimates."));
    if (!issues.length) return message("No problems found in these checks.");
    for (const issue of issues) {
      const o=scene.objects.find(item=>item.id===issue.id);
      const button=actionButton(issue.level+" · "+titleOf(o)+" — "+issue.message,()=>{
        tool.close(); exitMode(); select(o.id); focusItem(o);
      });
      body.append(button);
    }
  };

  function showMode(name) {
    if(name)drafting?.stop();
    const bar=$("mode-bar");
    bar.hidden=!name;
    bar.replaceChildren(node("strong",name||""),actionButton("Exit",exitMode));
    if(room){
      const picker=node("select");
      picker.setAttribute("aria-label","Isolate floor");
      for(let i=0;i<stories.length;i++)picker.add(new Option("Floor "+(i+1),i));
      picker.value=story;
      picker.onchange=()=>switchFloor(+picker.value);
      const slider=node("input"),value=node("span");
      slider.type="range";slider.min=".2";slider.step=".05";
      slider.max=Math.max(.2,Math.min(5,storyCeiling(house())-storyBase(house())-.15));
      slider.value=cut;slider.id="room-cut";slider.setAttribute("aria-label","Wall cut height in metres");
      const update=()=>{cut=+slider.value;value.textContent=cut.toFixed(2)+" m";};
      update();slider.oninput=()=>{update();draw();};
      bar.insertBefore(actionButton("Designer",openDesigner,true),bar.lastChild);
      if(stories.length>1)bar.insertBefore(picker,bar.lastChild);
      if(in3d)bar.lastChild.before(slider,value);
    }
    for (const [id,on] of [["interior",room],["walk",walking]]) $(id).setAttribute("aria-pressed",String(Boolean(on)));
    for (const id of ["terrain-open","work-floor","line","street","generate-open","view-toggle","cutaway","fit"]) $(id).disabled=Boolean(name) || (id==="view-toggle" && !view);
    document.body.classList.toggle("walking",Boolean(walking));
    hint();
  }
  function leaveRoom() {
    room=null;
    stories=[];story=0;
    showMode(null);
  }
  let previousShell;
  function switchFloor(index){
    story=index;
    const b=house();
    select(null);
    showMode(byId.get(b.asset).name);
    focusItem({...b,z:b.z+storyBase(b)});
  }
  const openDesigner=setupInteriorDesigner({
    assets:byId,inside,insert,switchFloor,
    state:()=>({building:house(),objects:scene.objects,floors:stories,index:story}),
    focus:o=>{select(o.id);focusItem(o);},
    frame:(point,width,depth)=>{
      if(!in3d)return;
      view.fit({width:Math.max(width,4),depth:Math.max(depth,4)},[point.x,point.y,point.z]);
      draw();
    }
  });
  function exitMode() {
    if (!walking && !room) return;
    if (walking) { view?.walk(null); walking=null; }
    leaveRoom();
    select(null);
    fit();
  }
  $("interior").onclick=()=>{
    if (room) return exitMode();
    const obj=primary(), asset=byId.get(obj?.asset);
    if (asset?.category!=="Buildings" || obj.hidden) return status("Select a visible building");
    if (!poiInteriors.canEnter(asset) || obj.pitch || obj.roll || poiProject.scaleOf(obj)[2]<=0) return status("No reachable floor found for this building");
    previousShell=obj.asset;
    stories=poiDesigner.floors(asset);
    room=obj.id;
    if (view) changeView(true);
    switchFloor(0);
    openDesigner();
    status("Interior isolated · place props on reachable floors · use 0.25 m snap for fine placement");
  };
  $("walk").onclick=()=>{
    if (walking) return exitMode();
    if (!view) return status("Walk requires WebGL 2");
    const start=primary() || {x:0,y:0};
    exitMode(); changeView(true); select(null);
    const eye=[start.x,start.y,terrainHeight(start)+1.7];
    walking={eye,keys:new Set(),heading:view.walk(eye),height:1.7};
    showMode("Walk · 1.7 m"); draw();
    let last=performance.now();
    const current=walking;
    function tick(now) {
      if (current!==walking) return;
      const {eye,keys,heading}=current;
      const dt=Math.min(.05,(now-last)/1000);
      last=now;
      if (keys.size && !document.querySelector("dialog[open]")) {
        const speed=dt*(keys.has("ShiftLeft")||keys.has("ShiftRight") ? 10 : 3);
        const f=Number(keys.has("KeyW"))-Number(keys.has("KeyS"));
        const r=(Number(keys.has("KeyD"))-Number(keys.has("KeyA")))*(viewAppearance.mirror?-1:1);
        eye[0]=clamp(eye[0]+speed*(r*Math.cos(heading)-f*Math.sin(heading)),-scene.plane.width/2,scene.plane.width/2);
        eye[1]=clamp(eye[1]+speed*(r*Math.sin(heading)+f*Math.cos(heading)),-scene.plane.depth/2,scene.plane.depth/2);
        current.height=clamp(current.height+dt*(Number(keys.has("KeyE"))-Number(keys.has("KeyQ"))),.4,8);
        eye[2]=terrainHeight({x:eye[0],y:eye[1]})+current.height;
        $("mode-bar").firstChild.textContent="Walk · "+current.height.toFixed(1)+" m";
        draw();
      }
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  };
  window.addEventListener("keyup",e=>walking?.keys.delete(e.code));
  window.addEventListener("blur",()=>walking?.keys.clear());

  function tagGeneration(result,theme=generatorTheme.value) {
    const ids=new Map(result.objects.map(o=>[o,crypto.randomUUID()]));
    const batch=crypto.randomUUID();
    const inside=new Set(result.interiorObjects), loot=new Set(result.interiorSpawns), scatter=new Set(result.clutter);
    return result.objects.map(obj=>{
      const owner=ids.get(result.owners?.get(obj));
      const layer=obj.network ?? (theme==="nature" ? "nature" : scatter.has(obj) ? "clutter" :
        inside.has(obj) ? "furniture" : loot.has(obj) ? "loot" : theme==="underground" ? "basement" : "layout");
      return {...obj,id:ids.get(obj),batch,layer,...(owner ? {owner} : {})};
    });
  }
  function refreshRooms(buildings,layer,kept,seed) {
    const props=new Map();
    let lootAsset;
    for (const a of byId.values()) {
      if (a.category==="Props" && a.bounds && !props.has(a.name)) props.set(a.name,a);
      if (a.name==="Item spawner") lootAsset=a;
    }
    const output=[], next=poiGenerator.random(seed);
    const occupied=kept.filter(o=>o.asset!==STREET && byId.get(o.asset)?.category!=="Buildings")
      .map(o=>poiGenerator.footprint(o,byId));
    for (const building of buildings) {
      if (building.locked || building.pitch || building.roll || poiProject.scaleOf(building).some(v=>v!==1)) continue;
      const contents=poiInteriors.populate(building,byId.get(building.asset),props,"random",{
        furnishings:layer!=="loot",lootAsset:layer==="furniture" ? null : lootAsset,disorder:.5,next});
      for (const o of contents) {
        const poly=poiGenerator.footprint(o,byId);
        if (!inside(o) || occupied.some(p=>poiGenerator.overlaps(poly,p))) continue;
        occupied.push(poly);
        output.push({...o,id:crypto.randomUUID(),owner:building.id,batch:building.batch||building.id,
          layer:o.asset===lootAsset?.id ? "loot" : "furniture"});
      }
    }
    return output;
  }
  $("regen").onclick=()=>{
    const houses=scene.objects.filter(o=>byId.get(o.asset)?.category==="Buildings" && !o.locked && !o.hidden);
    const targets=room ? houses.filter(o=>o.id===room) :
      selection.size ? houses.filter(o=>selection.has(o.id)) : houses;
    const layer=node("select");
    layer.id="regen-layer";
    if (targets.length) for (const [id,title] of [["rooms","Furniture + indoor loot"],["furniture","Furniture only"],["loot","Indoor loot only"]])
      layer.add(new Option(title+" · "+targets.length+" building(s)",id));
    if (!room) {
      layer.add(new Option("Clutter · entire plane","clutter"));
      layer.add(new Option("Nature · entire plane","nature"));
      const batches=new Set(scene.objects.filter(o=>o.layer==="layout" && o.batch && (!selection.size || selection.has(o.id))).map(o=>o.batch));
      if (batches.size && (!selection.size || batches.size===1)) layer.add(new Option("Replace "+(selection.size?"selected":"latest")+" generated layout","layout"));
    }
    const {row,input}=textField("Seed",randomSeed());
    const report=node("p"), preview=node("canvas");
    preview.width=420; preview.height=230;
    preview.id="regen-preview";
    const apply=actionButton("Apply changes",()=>{},true);
    const run=()=>{
      apply.disabled=true;
      preview.hidden=true;
      report.textContent="";
      if (!input.value.trim()) { report.textContent="Enter a seed."; return; }
      const seed=input.value.trim(), key=layer.value;
      const scatter=key==="clutter" || key==="nature";
      const batch=scene.objects.findLast(o=>o.batch && o.layer==="layout" && (!selection.size || selection.has(o.id)))?.batch;
      const targetIds=new Set(targets.map(o=>o.id));
      const remove=new Set(scene.objects.filter(o=>!o.locked && !o.hidden && o.batch &&
        (key==="layout" ? o.batch===batch : scatter ? o.layer===key :
        targetIds.has(o.owner) && (key==="rooms" ? ["loot","furniture"].includes(o.layer) : o.layer===key))).map(o=>o.id));
      const kept=scene.objects.filter(o=>!remove.has(o.id));
      if (key==="layout" && kept.some(o=>remove.has(o.owner) || o.batch===batch)) {
        report.textContent="This batch contains protected objects or attached manual items. Choose a smaller layer."; return;
      }
      let replacements;
      if (scatter || key==="layout") {
        const theme=scatter ? key : ["nature","clutter","underground","networks"].includes(generatorTheme.value) ? "random" : generatorTheme.value;
        const result=poiGenerator.generate({...generationOptions(seed),scene:{...scene,objects:kept},theme,avoid:true,...(scatter?{power:false,rail:false}:{})});
        if (result.error) { report.textContent=result.error; return; }
        replacements=tagGeneration(result,theme);
      } else {
        replacements=refreshRooms(targets,key,kept,seed);
        // Never empty a room for which the mesh has no supported replacement.
        const replaced=new Set(replacements.map(o=>o.owner+"/"+o.layer));
        for (const o of scene.objects) if (remove.has(o.id) && !replaced.has(o.owner+"/"+o.layer)) {
          remove.delete(o.id); kept.push(o);
        }
      }
      if (!replacements.length) { report.textContent="No suitable space or accessible unscaled rooms. Existing items kept."; return; }
      report.textContent=remove.size+" removed · "+replacements.length+" proposed · "+kept.length+" unchanged";
      preview.hidden=false;
      const ctx=preview.getContext("2d");
      const bounds=poiGenerator.layoutBounds([...scene.objects.filter(o=>remove.has(o.id)),...replacements],byId);
      const scale=Math.min(398/Math.max(1,bounds.maxX-bounds.minX),210/Math.max(1,bounds.maxY-bounds.minY));
      ctx.clearRect(0,0,420,230);
      for (const [items,color] of [[kept,"#657078"],[scene.objects.filter(o=>remove.has(o.id)),"#ef876b"],[replacements,"#80e3ac"]]) {
        ctx.fillStyle=color;
        for (const item of items) ctx.fillRect(208+(item.x-(bounds.minX+bounds.maxX)/2)*scale,113+(item.y-(bounds.minY+bounds.maxY)/2)*scale,4,4);
      }
      apply.disabled=false;
      apply.onclick=()=>commit("Regenerate "+key,()=>{scene.objects=[...kept,...replacements];},[]);
    };
    layer.onchange=run;
    input.oninput=()=>{apply.disabled=true; preview.hidden=true; report.textContent="Preview the new seed before applying.";};
    dialog("Selective regeneration",layer,node("small","Only generated items in this layer are replaced. Hidden, locked and manual items stay. Layout uses the current generator settings and may move the whole batch."),row,
      actionButton("Preview seed",run),preview,node("small","Grey · kept     Coral · removed     Green · proposed"),report,apply);
    run();
  };

  $("scene-filter").oninput=scenePanel;
  const projectActions=[...$("project-actions").children];
  const menu=$("project-menu");
  function dragAsset(id,x,y) {
    const point=id && (in3d?pickGround(x,y):toWorld(x,y));
    dropPreview=null;
    if (point && inside(point) && !(room && byId.get(id)?.category==="Buildings")) {
      const obj=newPlacement(id,snap(point),active===id?heldYaw:0);
      if (Number.isFinite(obj.z)) dropPreview=obj;
    }
    draw();
    return !!dropPreview;
  }
  browser=poiBrowser.setup({
    assets:byId,rows:searchableAssets,makeButton:assetButton,preview:assetPreview,refresh:library,status,position,
    canDrop:()=>isArchitect()&&!walking&&!handleDrag&&$("sculpt-bar").hidden&&!(in3d && view?.elevation()),
    onDrag:dragAsset,
    onDrop(id,x,y){
      if(!dragAsset(id,x,y))return status("Drop inside the plane on a reachable surface");
      const obj=dropPreview;
      dropPreview=null; hover=null;
      drafting.stop(); cancelPlacement(); active=streetStart=null;heldYaw=0;
      add(id,{x:obj.x,y:obj.y},obj);
      library();hint();
    }
  });
  construction=setupConstruction({
    assets:byId,height:terrainHeight,snap,inside,draw,movable,insert,title:titleOf,
    state(){
      if(walking||handleDrag||gesture?.obj||gesture3d?.obj||!$("sculpt-bar").hidden){
        status("Finish walking, dragging or sculpting first.");return;
      }
      drafting.stop();
      return {scene,items:chosen(),primary:primary(),asset:active||primary()?.asset,visible:scene.objects.filter(isVisible),owner:room};
    },
    apply(next){
      const original=chosen();
      if(!movable(original)||original.length!==next.length||next.some((o,i)=>o.id!==original[i].id))
        return status("The selection changed. Reopen Construct.");
      commit("Construction",()=>original.forEach((o,i)=>Object.assign(o,next[i])),[...selection],selected);
    }
  });
  drafting=poiDraft.setup({
    assets:byId,draw,status,height:terrainHeight,check:checkScene,has3D:()=>!!view,
    canView:()=>!room&&!walking&&!handleDrag&&$("sculpt-bar").hidden,
    canMeasure:()=>!walking&&!room&&!gesture&&!gesture3d&&!handleDrag&&$("sculpt-bar").hidden,
    cancel:()=>{if(active||stamp||lineMode)select(null);},
    sample(x,y){
      if(in3d && view.elevation())return view.elevationPoint(x,y);
      const p=in3d?pickGround(x,y):toWorld(x,y);
      return p && inside(p)?{...p,z:terrainHeight(p)}:null;
    },
    camera(name){
      const plan=name==="blueprint"||name==="top";
      view?.setElevation(null);
      changeView(!plan);
      if(!plan && view && name!=="perspective"){
        if(active||stamp||lineMode)select(null);
        view.setElevation(name,scene.plane);
        status("Elevation · Pan with Shift + right-drag. Use Z handles to adjust height or right-drag to orbit.");
      } else status(plan?"Plan view · +X right, +Y down":"Perspective view");
    }
  });
  for(const id of ["walk","interior","sculpt-open","prefabs","line"])$(id).addEventListener("click",()=>{
    drafting.stop();
    if(view?.elevation())drafting.choose("perspective");
  },true);
  const architect=setupArchitect(draw);
  const accessPanel=setupAccessPanel({
    scene:()=>scene,assets:byId,primary,status,
    available:()=>!walking&&!room&&!gesture&&!handleDrag&&$("sculpt-bar").hidden,
    save(plan,addition){
      const items=addition?[...addition.roads,...addition.markers].map(o=>({...o,id:crypto.randomUUID()})):[];
      commit(addition?.editing?"Add bay spawners":addition?"Add parking row":"Keep access plan",()=>{
        scene.access=structuredClone(plan);
        if(addition){
          scene.objects.push(...items);
          if(addition.editing)return;
          if(addition.grid?.some(Boolean))scene.sculpt=addition.grid;
          else delete scene.sculpt;
        }
      },items.length?items.map(o=>o.id):[...selection],items.at(-1)?.id??selected);
    },
    focus(o){
      drafting.stop();resetSlice();levelPicker.value="";workZ=null;$("scene-filter").value="";
      select(o.id);focusItem(o);status(titleOf(o)+(o.hidden?" · Hidden placement":""));
    }
  });
  const spawns=setupSpawnInspector({
    scene:()=>scene,status,draw,canOpen:()=>!walking&&!handleDrag&&$("sculpt-bar").hidden,
    commit:(action,apply)=>commit(action,apply,[...selection],selected),
    jump(items){
      exitMode();drafting.stop();
      resetSlice();levelPicker.value="";workZ=null;
      $("scene-filter").value="";
      if(document.body.classList.contains("scene-closed"))$("toggle-scene").click();
      const first=items[0];
      select(first.id,items.map(o=>o.id));
      $("details").scrollTop=0;
      if(items.length===1)focusItem(first);
      status(first.hidden?"Marker hidden · use Show to reveal it":items.length+" selected · "+titleOf(first));
    }
  });
  document.addEventListener("click",e=>{
    if (!menu.contains(e.target) || e.target.closest("button")) menu.open=false;
  });
  function switchLayout(name) {
    browser.rememberPosition();
    browser.hide();
    drafting?.reset();
    view?.setElevation(null);
    const layout=["classic","studio","canvas","survey"].includes(name) ? name : "architect";
    architect.detach();
    menu.hidden=layout==="classic";
    menu.open=false;
    $("project-actions").replaceChildren(...projectActions);
    if (!menu.hidden) for (const id of ["new","open","stock-open","poi-open","access-open","world-open","save-pois-open","forget-game-current"])
      menu.querySelector("div").append($(id));
    document.body.dataset.layout=layout;
    document.body.classList.remove("scene-closed");
    $("layout").value=layout;
    $("toggle-scene").setAttribute("aria-pressed","true");
    if (layout==="architect") architect.attach();
    try { localStorage.setItem("poi-layout",layout); localStorage.setItem("poi-layout-v2","1"); } catch {}
    library();
    properties();
    requestAnimationFrame(()=>{ if (room && house()) focusItem(house()); else if (!walking) fit(); });
  }
  $("layout").onchange=e=>switchLayout(e.target.value);
  $("toggle-scene").onclick=()=>{
    if (document.body.dataset.layout==="architect") return architect.toggleScene();
    const closed=document.body.classList.toggle("scene-closed");
    $("toggle-scene").setAttribute("aria-pressed",String(!closed));
    requestAnimationFrame(draw);
  };
  let surveyView;
  function renderSurvey() {
    if (document.body.dataset.layout!=="survey" || !generateDialog.open || !view) return;
    const preview=$("survey-model");
    if (!preview.clientWidth) return;
    try {
      surveyView ??=createPoi3D(preview,byId,renderSurvey);
      const objects=generated?.objects||[];
      const data={...scene,stockTile:generated?.stockTile??scene.stockTile,objects:[...scene.objects.filter(isVisible),...objects.map((o,i)=>({...o,id:"preview-"+i}))]};
      if (objects.length && $("generate-view").value==="layout") {
        const {minX,maxX,minY,maxY}=poiGenerator.layoutBounds(objects,byId);
        const x=(minX+maxX)/2,y=(minY+maxY)/2;
        surveyView.fit({width:maxX-minX,depth:maxY-minY},[x,y,terrainHeight({x,y})]);
      } else surveyView.fit(scene.plane);
      if (generatorTheme.value==="nuclear") surveyView.zoom(65);
      else surveyView.zoom(-120);
      surveyView.draw(data,null,null,viewAppearance);
    } catch { preview.hidden=true; }
  }
  let initialLayout;
  try {
    initialLayout=localStorage.getItem("poi-layout");
    // Earlier builds wrote Classic even if the user never chose a layout.
    if (initialLayout==="classic" && !localStorage.getItem("poi-layout-v2")) initialLayout=null;
  } catch {}
  switchLayout(initialLayout);
  $("dock-filter").onchange=()=>{$("assets").scrollLeft=0; library();};
  $("assets").addEventListener("wheel",e=>{
    if (document.body.dataset.layout==="canvas" && !e.deltaX && e.deltaY) {
      $("assets").scrollLeft+=e.deltaY;
      e.preventDefault();
    }
  },{passive:false});
  $("walk").disabled=!view;
  $("walk").title="WASD · drag to look · Q/E height · Esc to exit";
  $("survey-model").hidden=!view;
  storage().then(()=>storeData("recovery","getAll")).then(rows=>{
    if (rows.length) $("recover").textContent="Recovery · "+rows.length;
  }).catch(()=>{$("recover").title="Local storage unavailable";});

  $("catalog-count").textContent = catalog.assets.length.toLocaleString() + " assets";
  library();
  scenePanel();
  changeView(in3d);
  status(view ? "Ready" : "Top view ready · WebGL 2 unavailable");
})();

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
  let heldYaw = 0;
  const nextYaw = yaw => (((yaw % 360) + 45 + 360) % 360);
  const history = [];
  let savedScene = JSON.stringify(scene);
  let zoom = 1, cx = 0, cy = 0, hover = null, gesture = null;
  const canvas = $("map"), ctx = canvas.getContext("2d"), canvas3d = $("map3d");
  let view, gesture3d = null, fitted2d = false, fitted3d = false;
  try { view = window.createPoi3D(canvas3d, byId, () => { if (in3d) draw(); }); }
  catch (error) { console.warn("3D viewport unavailable", error); }
  let in3d = Boolean(view);
  const viewAppearance = {cutaway:false, textures:true, minutes:720};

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
    $("undo").disabled = !history.length && !streetStart;
  }
  function remember(action) {
    history.push({scene: structuredClone(scene), selected, action});
    if (history.length > 100) history.shift();
    updateUndo();
  }
  function undo() {
    if (gesture?.obj || gesture3d?.obj) return;
    if (streetStart) {
      streetStart = null;
      hint();
      draw();
      status("Road start cleared");
      return;
    }
    const previous = history.pop();
    if (!previous) return;
    scene = previous.scene;
    selected = previous.selected;
    dirty = JSON.stringify(scene) !== savedScene;
    updateUndo();
    scenePanel();
    draw();
    status("Undid " + previous.action);
  }
  function movePlacement(drag, point) {
    if (point.x === drag.obj.x && point.y === drag.obj.y) return;
    if (!drag.moved) remember("move");
    drag.moved = true;
    Object.assign(drag.obj, point);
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
  const position = e => [e.offsetX, e.offsetY];
  const stockTile = () => poiStock.get(scene.stockTile);
  const terrainHeight = ({x,y}) => poiStock.height(stockTile(),x,y) ?? 0;
  function pickGround(x,y) {
    const tile = stockTile();
    return tile ? view.pointOnTerrain(tile,x,y) : view.pointOnPlane(x,y);
  }
  const titleOf = obj => obj.asset === STREET ? roadTypes[obj.roadType ?? "street"].name : byId.get(obj.asset)?.name || obj.asset.split(".").pop();
  function streetBetween(start, end) {
    const dx = end.x-start.x, dy = end.y-start.y;
    const roadType = roadPicker.value, roadShape = roadShapePicker.value;
    return {asset: STREET, x: (start.x+end.x)/2, y: (start.y+end.y)/2, z: terrainHeight({x:(start.x+end.x)/2,y:(start.y+end.y)/2}), scale: 1,
            yaw: Math.atan2(dy,dx)*180/Math.PI, length: Math.hypot(dx,dy), width: roadTypes[roadType].width, roadType, roadShape};
  }
  function previewPlacement() {
    if (!active || !hover || !inside(hover)) return null;
    const point = snap(hover);
    if (active !== STREET) return {asset: active, ...point, z: terrainHeight(point), yaw: heldYaw, scale: 1};
    const road = streetBetween(streetStart || point, point);
    return road.length >= .1 ? road : {...road, length: .25, width: .25, roadShape: "straight"};
  }
  function placeAt(point) {
    if (!point || !inside(point)) return;
    const snapped = snap(point);
    if (active !== STREET) {
      add(active, snapped, {z: terrainHeight(snapped), yaw: heldYaw, scale: 1});
      return;
    }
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
    streetStart = null;
    active = null;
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
      streetStart = null;
      heldYaw = 0;
      active = active === asset.id ? null : asset.id;
      selected = null;
      library();
      scenePanel();
      hint();
      draw();
    };
    return button;
  }
  function library() {
    $("tabs").replaceChildren(...categories.map(name => {
      const button = node("button", name);
      button.setAttribute("aria-pressed", String(name === category));
      button.onclick = () => {
        if (category === name) return;
        category = name;
        if (active !== STREET) active = null;
        $("assets").scrollTop = 0;
        library();
        hint();
        draw();
      };
      return button;
    }));
    const list = $("assets"), scrollTop = list.scrollTop;
    const words = normalized($("search").value).split(" ").filter(Boolean);
    const menu = menus.get(category);
    const root = {groups: new Map(), assets: [], count: 0};
    for (const {asset,path,searchText} of searchableAssets) {
      if (asset.category !== category || !words.every(word => searchText.includes(word))) continue;
      let branch = root;
      branch.count++;
      for (const part of path) {
        if (!branch.groups.has(part)) branch.groups.set(part,{groups: new Map(), assets: [], count: 0});
        branch = branch.groups.get(part);
        branch.count++;
      }
      branch.assets.push(asset);
    }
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
    list.replaceChildren(...(root.count ? render(root) : [node("p", "No matching assets in " + category.toLowerCase() + ".", "empty")]));
    list.scrollTop = scrollTop;
  }
  const sceneFolders=new Map();
  function scenePanel() {
    $("title").textContent = scene.name;
    const tile = stockTile();
    $("size").textContent = scene.plane.width + " × " + scene.plane.depth + " m" + (tile ? " · " + tile.name : "");
    $("count").textContent = scene.objects.length + " placed";
    const list=$("objects");
    const scrollTop=list.scrollTop;
    const groups=new Map([...categories,"Roads"].map(label=>[label,new Map()]));
    for (const obj of scene.objects) {
      const category=obj.asset===STREET ? "Roads" : byId.get(obj.asset)?.category || "Other";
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
      group.open=sceneFolders.get(key) ?? (!nested && scene.objects.length<=12);
      summary.onclick=()=>sceneFolders.set(key,!group.open);
      return group;
    }
    const sections=[];
    for (const [category,models] of groups) {
      if (!models.size) continue;
      const count=[...models.values()].reduce((n,items)=>n+items.length,0);
      const section=folder(category,category,count);
      sections.push(section);
      for (const [name,items] of [...models].sort(([a],[b])=>a.localeCompare(b,undefined,{numeric:true}))) {
        const repeated=items.length>1;
        const key=JSON.stringify([category,name]);
        const parent=repeated ? folder(name,key,items.length,true) : section;
        if (repeated) section.append(parent);
        items.forEach((obj,index)=>{
          const button=node("button",undefined,"object");
          button.setAttribute("aria-pressed",String(obj.id===selected));
          button.append(node("span",obj.asset===STREET ? "═" : glyphs[category] || "?","glyph"),
            node("span",repeated ? name+" #"+(index+1) : name));
          button.onmouseenter=()=>{button.title="X "+obj.x.toFixed(2)+" · Y "+obj.y.toFixed(2)+" · Z "+obj.z.toFixed(2);};
          button.onclick=()=>select(obj.id);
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
    list.replaceChildren(...(sections.length ? sections : [node("p","Select an asset and click the plane.","empty")]));
    list.scrollTop=scrollTop;
    properties();
    if (current) {
      const row=current.getBoundingClientRect(), box=list.getBoundingClientRect();
      if (row.top<box.top) list.scrollTop+=row.top-box.top;
      else if (row.bottom>box.bottom) list.scrollTop+=row.bottom-box.bottom;
    }
  }
  function properties() {
    const panel = $("details");
    const obj = scene.objects.find(item => item.id === selected);
    if (!obj) {
      panel.replaceChildren(node("p", "Select a placement to edit its transform."));
      return;
    }
    panel.replaceChildren(node("h2", titleOf(obj)), node("small", obj.asset === STREET ? "Road segment" : obj.asset, "path"));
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
    for (let i = 0; i < fields.length; i += 2) {
      const row = node("div", undefined, "pair");
      for (const [key, title, min, max] of fields.slice(i, i + 2)) {
        const label = node("label", title), input = node("input");
        input.type = "number";
        input.step = "any";
        input.required = true;
        const fallback = /^scale[XYZ]$/.test(key) ? 1 : 0;
        input.value = obj[key] ?? fallback;
        if (min !== undefined) input.min = min;
        if (max !== undefined) input.max = max;
        input.onchange = () => {
          if (fallback === 1) input.setCustomValidity(input.valueAsNumber === 0 ? "Scale cannot be zero." : "");
          if (!input.checkValidity()) {
            input.reportValidity();
            input.value = obj[key] ?? fallback;
            input.setCustomValidity("");
            return;
          }
          if ((obj[key] ?? fallback) === input.valueAsNumber) return;
          remember(title.toLowerCase() + " edit");
          obj[key] = input.valueAsNumber;
          dirty = true;
          draw();
        };
        label.append(input);
        row.append(label);
      }
      panel.append(row);
    }
    if (obj.asset === STREET) {
      const label = node("label", "Road shape"), picker = node("select");
      addRoadShapeOptions(picker);
      picker.value = obj.roadShape ?? "straight";
      picker.onchange = () => {
        remember("road shape edit");
        obj.roadShape = picker.value;
        dirty = true;
        draw();
      };
      label.append(picker);
      panel.append(label);
    }
    const actions = node("div", undefined, "actions");
    const copy = node("button", "Duplicate"), remove = node("button", "Delete");
    copy.onclick = () => add(obj.asset, snap({x: obj.x + 1, y: obj.y + 1}), obj, "duplication");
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
    }
    actions.append(copy, remove);
    panel.append(actions);
  }
  function select(id) {
    if (active) { active = null; streetStart = null; library(); }
    selected = id;
    scenePanel();
    hint();
    draw();
  }
  function add(asset, point, from, action = "placement") {
    const obj = {id: crypto.randomUUID(), asset, ...point, z: from.z, yaw: from.yaw, scale: from.scale};
    if (asset === STREET) Object.assign(obj, {length: from.length, width: from.width, roadType: from.roadType ?? "street", roadShape: from.roadShape ?? "straight", ...(from.drape ? {drape:true} : {})});
    if (asset !== STREET) {
      if (from.pitch !== undefined) obj.pitch=from.pitch;
      if (from.roll !== undefined) obj.roll=from.roll;
      for (const axis of ["scaleX","scaleY","scaleZ"]) if (from[axis] !== undefined) obj[axis]=from[axis];
    }
    remember(action);
    scene.objects.push(obj);
    selected = obj.id;
    dirty = true;
    status(titleOf(obj) + " placed");
    scenePanel();
    draw();
  }
  function removeSelection() {
    if (!selected) return;
    remember("deletion");
    scene.objects = scene.objects.filter(obj => obj.id !== selected);
    dirty = true;
    select(null);
    status("Placement deleted");
  }
  function hint() {
    canvas.style.cursor = canvas3d.style.cursor = active ? "crosshair" : "default";
    const controls = in3d ? "Right-drag to orbit · Shift + right-drag to pan · Wheel to zoom" :
      "Drag placements to move · Right-drag to pan · Wheel to zoom";
    updateUndo();
    $("street").setAttribute("aria-pressed", String(active === STREET));
    if (active === STREET) {
      $("hint").textContent = (streetStart ? "Click the end of the road" : "Click the start of the road") + " · Esc to cancel";
    } else {
      $("hint").textContent = active ? "Click to place " + byId.get(active).name + " · R to rotate (" + heldYaw + "°) · Esc to stop" :
        selected ? controls + " · R to rotate selection" : controls;
    }
  }
  function fit() {
    if (in3d) {
      view.fit(scene.plane);
      fitted3d = true;
      draw();
      return;
    }
    fitted2d = true;
    const w = canvas.clientWidth, h = canvas.clientHeight;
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
    const chosen = obj.id === selected;
    ctx.save();
    ctx.translate(...toScreen(obj.x, obj.y));
    ctx.rotate(obj.yaw * Math.PI / 180);
    ctx.globalAlpha = ghost ? .55 : 1;
    ctx.fillStyle = color + "88";
    ctx.strokeStyle = chosen ? "#fff0cb" : color;
    ctx.lineWidth = chosen ? 2 : 1;
    const g = geometry(obj);
    if (obj.asset === STREET) {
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
  function draw() {
    if (in3d) {
      view.draw(scene, selected, previewPlacement(), viewAppearance);
      return;
    }
    const w = canvas.clientWidth, h = canvas.clientHeight, dpr = devicePixelRatio;
    if (!w || !h) return;
    if (canvas.width !== Math.round(w*dpr) || canvas.height !== Math.round(h*dpr)) {
      canvas.width = Math.round(w*dpr);
      canvas.height = Math.round(h*dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#161c19";
    ctx.fillRect(0, 0, w, h);
    const {width, depth} = scene.plane;
    const [x, y] = toScreen(-width/2, -depth/2);
    ctx.fillStyle = "#41392b";
    ctx.fillRect(x, y, width*zoom, depth*zoom);
    const tile = stockTile();
    if (tile) poiStock.drawPlan(ctx,tile,x,y,width*zoom,depth*zoom);
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, width*zoom, depth*zoom); ctx.clip();
    const grid = 10 ** Math.floor(Math.log10(55 / zoom));
    const step = grid * ([1, 2, 5, 10].find(factor => grid * factor * zoom >= 24) || 10);
    ctx.strokeStyle = "#e4c39126";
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
    ctx.strokeStyle = "#a88b62";
    ctx.strokeRect(x, y, width*zoom, depth*zoom);
    for (const obj of scene.objects) if (obj.asset === STREET) paintPlacement(obj);
    for (const obj of scene.objects) if (obj.asset !== STREET && obj.id !== selected) paintPlacement(obj);
    const picked = scene.objects.find(obj => obj.id === selected && obj.asset !== STREET);
    if (picked) paintPlacement(picked);
    const ghost = previewPlacement();
    if (ghost) paintPlacement(ghost, true);
    ctx.fillStyle = "#acb6a6";
    ctx.font = "12px Segoe UI";
    ctx.fillText("+X →   +Y ↓", 12, 21);
    ctx.fillText("Grid " + step + " m", 12, 39);
  }
  function hit(x, y) {
    const priority = obj => obj.id === selected ? 2 : obj.asset === STREET ? 0 : 1;
    return scene.objects.slice().reverse().sort((a, b) => priority(b) - priority(a)).find(obj => {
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
    if (e.button !== 0) gesture = {x, y, cx, cy};
    else if (active) {
      placeAt(point);
      return;
    } else {
      const obj = hit(x, y);
      select(obj?.id || null);
      if (!obj) return;
      gesture = {obj, x, y, origin: {x: obj.x, y: obj.y}};
    }
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = e => {
    const [x, y] = position(e);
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
    if (gesture?.moved) properties();
    gesture = null;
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
    if (![0, 1, 2].includes(e.button) || gesture3d) return;
    const [x,y] = position(e);
    if (e.button === 0 && active) {
      placeAt(pickGround(x,y));
      return;
    }
    if (e.button === 0) {
      const obj = view.pick(x,y,scene.objects);
      select(obj?.id || null);
      if (!obj) return;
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
    const g = gesture3d;
    if (g?.mode === "move") {
      const point = view.pointOnPlane(x,y,g.obj.z);
      if (point && (g.moved || Math.hypot(x-g.x,y-g.y) >= 3)) {
        movePlacement(g, snap({x: g.origin.x + point.x-g.anchor.x, y: g.origin.y + point.y-g.anchor.y}));
      }
    } else if (g) {
      view[g.mode](x-g.x,y-g.y);
      Object.assign(g,{x,y});
    }
    update3dHover(x,y);
    draw();
  };
  canvas3d.onlostpointercapture = () => {
    if (gesture3d?.moved) properties();
    gesture3d = null;
  };
  canvas3d.onpointerleave = () => { hover = null; $("coords").textContent = ""; draw(); };
  canvas3d.oncontextmenu = e => e.preventDefault();
  canvas3d.addEventListener("wheel", e => {
    e.preventDefault();
    if (gesture3d) return;
    view.zoom(e.deltaY);
    update3dHover(...position(e));
    draw();
  }, {passive: false});
  canvas3d.addEventListener("webglcontextlost", () => {
    view = null;
    changeView(false);
    status("3D context lost. Reload the editor to restore 3D.");
  });
  const resize = new ResizeObserver(draw);
  resize.observe(canvas);
  resize.observe(canvas3d);

  function reset(project) {
    sceneFolders.clear();
    scene = project;
    history.length = 0;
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
      if (stockTile() && project.objects.length) focusPlacements(project.objects);
      const missing = project.objects.filter(obj => obj.asset !== STREET && !byId.has(obj.asset)).length;
      status(project.stockTile && !stockTile() ? "Project opened · stock tile reference unavailable" :
        missing ? "Project opened · " + missing + " missing asset reference(s)" : "Project opened");
    } catch (error) { status(error.message); }
  };
  window.poiWorkshopProject={
    snapshot:()=>structuredClone(scene),
    height:(ref,x,y)=>poiStock.height(poiStock.get(ref),x,y) ?? 0,
    apply:(draft,base)=>{
      if (JSON.stringify(scene)!==base) throw new Error("The main project changed. Export the Workshop copy to keep both versions.");
      const project=poiProject.parse(JSON.stringify(draft));
      remember("Workshop edits");
      scene.objects=project.objects;
      dirty=true;
      select(null);
      status("Workshop edits applied");
    }
  };
  function save() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(scene, null, 2)], {type: "application/json"}));
    const link = node("a");
    link.href = url;
    link.download = (scene.name.replace(/[^\p{L}\p{N}_-]+/gu, "-") || "poi") + ".uts-poi.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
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
    const w=previewCanvas.width, h=previewCanvas.height, tile=stockTile();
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
        if (obj.asset===STREET) {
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
    return {scene,assets:byId,rules:readRules(),theme:generatorTheme.value,seed,spawns:generatorSpawns.checked,
      interiors:generatorInteriors.checked,clutter:generatorClutter.checked,density:generatorDensity.value,
      minScale:natureMin.valueAsNumber,maxScale:natureMax.valueAsNumber,rotate:natureRotate.checked,avoid:natureAvoid.checked};
  }
  function showFitStatus(message) {
    fitStatus.textContent=message;
    fitStatus.hidden=!message;
  }
  const fitKey=()=>JSON.stringify([generatorTheme.value,generatorDensity.value,readRules(),generatorSpawns.checked,generatorInteriors.checked,generatorClutter.checked,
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
    for (const control of [generatorSpawns,generatorInteriors,generatorClutter]) control.disabled=clutterOnly;
    $("settlement-rules").hidden=$("find-best").hidden=clutterOnly;
    generatorDensity.disabled=theme==="clutter";
    generatorDensity.querySelector('option[value="standard"]').textContent=nature ? "Normal" : "Standard";
    $("nature-settings").hidden=!nature;
    for (const input of natureInputs) input.disabled=!nature;
    $("generate-apply").textContent=nature ? "Place nature" : clutterOnly ? "Place clutter" : "Place POI";
    const previousSeed=generated?.seed;
    generated=result ?? poiGenerator.generate(generationOptions(generatorSeed.value.trim()));
    if (!generated.error && generated.seed!==previousSeed) exhaustedScenarios.delete(fitKey());
    updateFitAvailability(fitMessage);
    $("generate-description").textContent=(nature ? "Scatter grasses, shrubs, rocks, and dead trees across the current terrain." : clutterOnly ? "Scatter loose props across the current plane." : poiGenerator.themes[theme]?.description) ||
      (generated.error ? "Choose a scenario from the seed." : generated.theme+" selected from the seed.");
    $("generate-apply").disabled=Boolean(generated.error);
    const details=generated.detail;
    const dimensions=scene.plane.width+" × "+scene.plane.depth+" m";
    $("generate-report").textContent=generated.error || (clutterOnly
      ? [dimensions,generated.clutter.length+(nature ? " nature props" : " clutter props")].join(" · ")
      : [dimensions,generated.centers.length+" / "+generated.target+" sites",
        ...(generated.extended ? [generated.extended+" connected blocks"] : []),
        ...(generated.offHighway ? [generated.offHighway+" off-highway"] : []),details.buildings+" buildings",
        ...(stockTile() ? ["up to "+generated.peakBuildings+" buildings at one site"] : []),
        details.props+" props",
        ...(generatorClutter.checked ? [generated.clutter.length+" clutter props"] : []),
        ...(generatorInteriors.checked ? [generated.interiorObjects.length+" furnishings"] : []),details.spawns+" spawn points",
        ...(generated.interiorSpawns.length ? [generated.interiorSpawns.length+" indoor loot points"] : [])].join(" · "));
    $("quality").textContent=generated.score==null ? "" : [
      "Quality "+generated.score+"/100 · "+details.buildings+"/"+generated.goal+" buildings · "+generated.parking+(generated.parking===1 ? " parking bay" : " parking bays"),
      [...new Set(generated.blocks.map(b=>b.theme+" ("+ruleInputs.condition.querySelector('option[value="'+b.condition+'"]').textContent+")"))].join(" · "),
      generated.events.length ? "Scenes · "+[...new Set(generated.events)].slice(0,4).join(", ") : "",
      generated.warnings.join(" · ")].filter(Boolean).join("\n");
    paintGeneration(generated);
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
  };
  $("generate-cancel").onclick=()=>generateDialog.close();
  generateDialog.addEventListener("close",()=>{fitSearch=null;});
  generatorTheme.onchange=generatorSeed.oninput=generatorSpawns.onchange=generatorInteriors.onchange=generatorClutter.onchange=generatorDensity.onchange=()=>previewGeneration();
  generatorDensity.onchange=()=>{
    ruleInputs.density.value=generatorDensity.value==="standard" ? 42 : 78;
    ruleInputs.density.oninput();
    previewGeneration();
  };
  fitButton.onclick=()=>rollSeedToFit();
  $("find-best").onclick=()=>rollSeedToFit(true);
  $("generate-reroll").onclick=rerollSeed;
  $("generate-view").onchange=()=>{if (generated) paintGeneration(generated);};
  $("generate-form").onsubmit=e=>{
    e.preventDefault();
    if (fitSearch || !generated || generated.error) return;
    const objects=generated.objects.map(obj=>({...obj,id:crypto.randomUUID()}));
    remember("generated "+generated.theme);
    scene.objects.push(...objects);
    dirty=true;
    generateDialog.close();
    select(null);
    focusPlacements(objects);
    status(generated.theme+" placed · seed "+generated.seed);
  };
  $("save").onclick = save;
  const pakButton = $("export-pak"), pakDialog = $("pak-export-dialog");
  const pakExporter = () => window.poiBrowserExport ?? window.pywebview?.api?.export_playable_pak;
  function enablePakExport() {
    pakButton.hidden = !pakExporter();
  }
  if (pakButton && pakDialog) {
    enablePakExport();
    window.addEventListener("pywebviewready", enablePakExport);
    pakButton.onclick = () => {
      pakDialog.returnValue = "";
      pakDialog.showModal();
    };
    pakDialog.addEventListener("close", async () => {
      if (pakDialog.returnValue !== "export") return;
      pakButton.disabled = true;
      try {
        const result = await pakExporter()(scene, $("pak-export-combine").checked);
        if (result.cancelled) return;
        if (result.error) throw new Error(result.error);
        status("Playable PAK saved · " + result.places.join(", ") + " · " + result.path);
      } catch (error) {
        status("Playable PAK export failed · " + error.message);
      } finally {
        pakButton.disabled = false;
      }
    });
  }
  $("undo").onclick = undo;
  $("fit").onclick = fit;
  roadPicker.onchange = roadShapePicker.onchange = draw;
  $("street").onclick = () => {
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
  $("view-toggle").onclick = () => changeView(!in3d);
  $("search").oninput = () => { $("assets").scrollTop = 0; library(); };
  document.addEventListener("keydown", e => {
    if ($("plane").open || $("stock-dialog").open || generateDialog.open) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); save(); return; }
    if (e.key === "Escape") { select(null); return; }
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "z") {
      if (e.target.closest("input:not([type=number]),textarea,[contenteditable=true]")) return;
      e.preventDefault();
      undo();
      return;
    }
    if (e.target.closest("input,select,textarea,[contenteditable=true]")) return;
    if (e.key === "Delete") removeSelection();
    if (e.key.toLowerCase() !== "r" || e.repeat || e.ctrlKey || e.metaKey || e.altKey ||
        gesture?.obj || gesture3d?.obj) return;
    if (active && active !== STREET) {
      e.preventDefault();
      heldYaw = nextYaw(heldYaw);
      hint();
      draw();
      return;
    }
    const obj = scene.objects.find(item => item.id === selected);
    if (!active && obj) {
      e.preventDefault();
      remember("rotation");
      obj.yaw = nextYaw(obj.yaw);
      dirty = true;
      properties();
      draw();
    }
  });
  window.addEventListener("beforeunload", e => {
    if (dirty) { e.preventDefault(); e.returnValue = ""; }
  });
  $("catalog-count").textContent = catalog.assets.length.toLocaleString() + " assets";
  library();
  scenePanel();
  changeView(in3d);
  status(view ? "Ready" : "Top view ready · WebGL 2 unavailable");
})();

window.setupPoiSave = function ({request, download, lastExport, native = false}) {
  const $ = id => document.getElementById("save-pois-" + id);
  const dialog = $("dialog"), source = $("source"), pak = $("pak");
  const map = $("map"), road = $("slot"), choices = $("choices"), status = $("status");
  const output = $("download"), first = $("first"), canvas = $("route-map");
  const pending = new Map();
  let inputs = {}, slots = [], maps = [], busy = false, missing = [], preferredSlot;

  function title(id) {
    return maps.find(item => item.slot === id)?.name ?? id;
  }

  function selectedSlot() {
    return slots.find(slot => String(slot.slot) === road.value);
  }

  function drawRoute(route, anchor) {
    canvas.hidden = route.length === 0;
    if (!route.length) return;
    const ctx = canvas.getContext("2d");
    const {width, height} = canvas;
    const points = anchor ? [...route, anchor] : route;
    const xs = points.map(point => point.x), ys = points.map(point => point.y);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const scale = Math.min((width - 84) / Math.max(1, x1 - x0), (height - 64) / Math.max(1, y1 - y0));
    const point = ({x, y}) => [width / 2 + (x - (x0 + x1) / 2) * scale, height / 2 + (y - (y0 + y1) / 2) * scale];
    ctx.fillStyle = "#202823";
    ctx.fillRect(0, 0, width, height);
    ctx.beginPath();
    route.forEach((step, i) => i ? ctx.lineTo(...point(step)) : ctx.moveTo(...point(step)));
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#e3b870";
    ctx.stroke();
    route.forEach((step, i) => {
      const [x, y] = point(step);
      const end = i === route.length - 1;
      ctx.beginPath();
      ctx.arc(x, y, end ? 8 : 5, 0, Math.PI * 2);
      ctx.fillStyle = end ? "#f7cc80" : i ? "#dbc8a5" : "#aaf0c5";
      ctx.fill();
      ctx.font = "13px system-ui";
      ctx.textAlign = "center";
      ctx.fillStyle = "#f5ecdc";
      ctx.fillText(String(i + 1), x, y - 12);
    });
    if (anchor) {
      const [x, y] = point(anchor);
      ctx.beginPath();
      ctx.setLineDash([4, 4]);
      ctx.moveTo(...point(route.at(-1)));
      ctx.lineTo(x, y);
      ctx.strokeStyle = "#bee6cb";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "#bee6cb";
      ctx.fillRect(x - 4, y - 4, 8, 8);
      ctx.fillText("POI", x, y + 18);
    }
  }

  function followSelection() {
    const slot = selectedSlot();
    const current = slots.find(row => row.place === map.value);
    const staged = Array.from(pending).find(([, place]) => place === map.value);
    const destination = staged ? slots.find(row => row.slot === staged[0]) :
      current && !pending.has(current.slot) ? current :
      slots.find(row => row.distance != null && !pending.has(row.slot) && Number(row.place.slice(-2))<=22);
    const start = destination?.anchor?.onFoot;
    $("foot").disabled = busy || !start;
    if (!start) $("foot").checked = false;
    $("foot-note").textContent = start ?
      "ZIP start on " + destination.road + " · about " + start.distance + " m away, facing the POI. Use a save made on foot. Vehicles stay at their saved positions." :
      "Queue a road with a known approach to enable the on-foot start.";
    const summary = current ? "In this save at " + current.road + "." : "No current assignment in this save.";
    $("location").textContent = title(map.value) + " · " + summary +
      (staged ? " Queued for " + slots.find(row => row.slot === staged[0]).road + "." : "") +
      (slot?.anchor ? " POI entrance area near X " + slot.anchor.x.toLocaleString() + " m, Y " +
        slot.anchor.y.toLocaleString() + " m." :
        slot ? " Selected road center X " + slot.x.toLocaleString() + " m, Y " + slot.y.toLocaleString() + " m." : "") +
      (slot?.approach ? " " + slot.approach : "");
    const route = slot?.route ?? [];
    drawRoute(route, slot?.anchor);
    $("directions").hidden = !route.length;
    $("steps").replaceChildren(...route.map(step => {
      const row = document.createElement("li");
      row.textContent = step.road + " · X " + step.x + " m, Y " + step.y + " m. " + step.instruction + ".";
      return row;
    }));
  }

  function renderPending() {
    $("pending").replaceChildren(...Array.from(pending, ([slot, name]) => {
      const item = document.createElement("li");
      const destination = slots.find(row => row.slot === slot);
      item.append(title(name) + " → " + destination.road + " (was " + title(destination.place) + ")");
      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "Remove";
      remove.disabled = busy;
      remove.onclick = () => { pending.delete(slot); renderPending(); };
      item.append(remove);
      return item;
    }));
    output.disabled = busy || !pending.size;
    $("bundle").disabled = busy || !slots.length;
    if (slots.length) followSelection();
  }

  function setBusy(value) {
    busy = value;
    for (const id of ["choose-save", "choose-pak", "use-export", "assign", "nearby", "random", "close", "map", "slot", "source", "pak"])
      $(id).disabled = value;
    first.disabled = value || slots[0]?.distance == null;
    renderPending();
  }

  async function inspect() {
    $("foot").checked = false;
    choices.hidden = true;
    slots = [];
    maps = [];
    missing = [];
    pending.clear();
    $("files").textContent = [inputs.save?.name, inputs.pak?.name].filter(Boolean).join(" · ");
    renderPending();
    if (!inputs.save || !inputs.pak) {
      status.textContent = "Select both files to see available slots.";
      return;
    }
    setBusy(true);
    status.textContent = "Reading saved road slots…";
    try {
      const result = await request("inspect-save", inputs);
      slots = result.slots;
      maps = result.maps;
      missing = result.missing;
      map.replaceChildren(...maps.map(({slot, name}) => new Option(name === slot ? slot : name + " · " + slot, slot)));
      if(maps.some(row=>row.slot===preferredSlot))map.value=preferredSlot;
      preferredSlot=undefined;
      road.replaceChildren(...slots.map(slot => {
        const distance = slot.distance == null ? " · no connected route" : " · ~" + slot.distance.toLocaleString() + " m by road";
        return new Option(slot.road + " · " + title(slot.place) + distance, slot.slot);
      }));
      selectCurrent();
      choices.hidden = false;
      status.textContent = slots.length + " roadside assignments. " +
        (missing.length ? "The selected PAK lacks " + missing.join(", ") + ". Keep their matching PAK installed." :
          "Routes estimate travel between road centers from the saved position.");
    } catch (error) {
      status.textContent = error.message;
    } finally {
      setBusy(false);
    }
  }

  function selectCurrent() {
    const current = slots.find(slot => slot.place === map.value);
    const staged = Array.from(pending).find(([, place]) => place === map.value);
    road.value = String(staged?.[0] ?? current?.slot ?? slots[0].slot);
    followSelection();
  }

  function queue(slot) {
    for (const [previous, name] of pending) {
      if (name === map.value) pending.delete(previous);
    }
    if (slots.find(row => row.slot === slot)?.place === map.value && !pending.has(slot)) {
      pending.set(slot, map.value);
      status.textContent = "Queued a spawner refresh for " + title(map.value) + " at its current road.";
    } else {
      pending.set(slot, map.value);
      status.textContent = "Assignment queued for " + selectedSlot().road + ".";
    }
    renderPending();
  }

  function assignRemaining(random) {
    const placed = new Set([...slots.map(slot => slot.place), ...pending.values()]);
    const remaining = maps.filter(({slot}) => !placed.has(slot));
    const candidates = slots.filter(slot => /^PLACE_(?:0[1-9]|1\d|2[0-2])$/.test(slot.place) &&
      !pending.has(slot.slot) && (random || slot.distance != null));
    if (!remaining.length || !candidates.length) {
      status.textContent = !remaining.length ? "All custom POIs from this PAK have an assignment." : "No eligible stock road slots are available.";
      return;
    }
    if (random) {
      for (let i = candidates.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
      }
    }
    const count = Math.min(remaining.length, candidates.length);
    for (let i = 0; i < count; i++) pending.set(candidates[i].slot, remaining[i].slot);
    map.value = remaining[0].slot;
    selectCurrent();
    renderPending();
    status.textContent = "Queued " + count + " of " + remaining.length + " remaining custom POIs.";
  }

  async function choose(kind, action) {
    setBusy(true);
    try {
      const file = await request(action, {});
      if (file.cancelled) return;
      if(action==="choose-pak")preferredSlot=undefined;
      inputs[kind] = file;
      await inspect();
    } catch (error) {
      status.textContent = error.message;
    } finally {
      setBusy(false);
    }
  }

  if (native) {
    for (const kind of ["save", "pak"]) {
      $(kind === "save" ? "source-label" : "pak-label").hidden = true;
      const button = $("choose-" + kind);
      button.hidden = false;
      button.onclick = () => choose(kind, "choose-" + kind);
    }
    output.textContent = "Save edited copy";
  } else {
    source.onchange = () => { inputs.save = source.files[0]; void inspect(); };
    pak.onchange = () => { preferredSlot=undefined; inputs.pak = pak.files[0]; void inspect(); };
  }
  map.onchange = selectCurrent;
  road.onchange = followSelection;
  $("assign").onclick = () => queue(Number(road.value));
  first.onclick = () => {
    road.value = String(slots[0].slot);
    queue(slots[0].slot);
  };
  $("nearby").onclick = () => assignRemaining(false);
  $("random").onclick = () => assignRemaining(true);
  output.onclick = async () => {
    setBusy(true);
    try {
      const assignments = Array.from(pending, ([slot, place]) => ({slot, place}));
      const result = await request("edit-save", native ? {assignments} : {assignments, pak: inputs.pak});
      if (result.cancelled) return;
      const filename = inputs.save.name;
      if (download) download(result.bytes, filename.replace(/\.sav$/i, "") + ".edited.sav");
      status.textContent = (result.path ? "Edited copy saved to " + result.path + ". " : "Edited copy downloaded. ") +
        window.poiSpawnSummary(result) + ". With the game closed, back up " + filename +
        " and replace it with the edited copy using the original filename. Keep the matching PAK installed.";
    } catch (error) {
      status.textContent = error.message;
    } finally {
      setBusy(false);
    }
  };
  $("bundle").onclick = async () => {
    setBusy(true);
    status.textContent = "Preparing the playtest bundle…";
    try {
      const payload = {
        place: map.value,
        onFoot: $("foot").checked,
        assignments: Array.from(pending, ([slot, place]) => ({slot, place})),
      };
      if (!native) Object.assign(payload, {pak: inputs.pak, saveName: inputs.save.name});
      const result = await request("bundle", payload);
      if (result.cancelled) {
        status.textContent = "Playtest bundle cancelled.";
        return;
      }
      const filename = inputs.save.name.replace(/\.sav$/i, "") + ".playtest.zip";
      if (download) download(result.bytes, filename);
      status.textContent = (result.path ? "Playtest ZIP saved to " + result.path : "Downloaded " + filename) +
        ". " + result.name + " is assigned to " + result.road +
        (result.walkDistance ? " with a start about " + result.walkDistance + " m away" : "") +
        ". " + window.poiSpawnSummary(result) + ". Open PLAYTEST.txt for setup and directions.";
    } catch (error) {
      status.textContent = error.message;
    } finally {
      setBusy(false);
    }
  };
  $("close").onclick = () => dialog.close();
  $("open").onclick = () => dialog.showModal();
  $("open").hidden = false;
  dialog.addEventListener("cancel", event => { if (busy) event.preventDefault(); });
  $("use-export").onclick = () => {
    if (native) return choose("pak", "use-export");
    inputs.pak = lastExport();
    pak.value = "";
    return inspect();
  };
  return function useExport(slot) {
    preferredSlot=slot;
    $("use-export").hidden = false;
    if (!dialog.open) dialog.showModal();
    return $("use-export").onclick();
  };
};

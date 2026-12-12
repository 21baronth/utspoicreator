export function setupSaveWorkflow(request, downloadBinary) {
  const $ = id => document.getElementById(`save-pois-${id}`);
  const dialog = $("dialog");
  const source = $("source"), pak = $("pak");
  const map = $("map"), road = $("slot"), choices = $("choices");
  const status = $("status"), output = $("download"), first = $("first");
  const pending = new Map();
  let slots = [];
  let customMaps = [];

  function renderPending() {
    $("pending").replaceChildren(...Array.from(pending, ([slot, name]) => {
      const item = document.createElement("li");
      const destination = slots.find(row => row.slot === slot);
      item.append(`${name} → ${destination.road} (was ${destination.place})`);
      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "Remove";
      remove.onclick = () => {
        pending.delete(slot);
        renderPending();
      };
      item.append(remove);
      return item;
    }));
    output.disabled = !pending.size;
  }

  async function inspect() {
    choices.hidden = true;
    slots = [];
    customMaps = [];
    pending.clear();
    renderPending();
    const saveFile = source.files[0], pakFile = pak.files[0];
    if (!saveFile || !pakFile) {
      status.textContent = "Select both files to see available slots.";
      return;
    }
    source.disabled = pak.disabled = true;
    status.textContent = "Reading saved road slots…";
    try {
      const result = await request("inspect-save", {save: saveFile, pak: pakFile});
      slots = result.slots;
      customMaps = result.maps;
      map.replaceChildren(...customMaps.map(name => new Option(name, name)));
      road.replaceChildren(...slots.map((slot, index) => {
        const distance = slot.distance == null ? "" : ` · ${slot.distance.toLocaleString()} m by road`;
        return new Option(`${index + 1}. ${slot.road} · ${slot.place}${distance}`, slot.slot);
      }));
      first.disabled = slots[0].distance == null;
      first.title = first.disabled ? "No connected route detected. Select a road slot manually." : "";
      choices.hidden = false;
      status.textContent = `${slots.length} assigned roadside POI slots in this save.`;
    } catch (error) {
      status.textContent = error.message;
    } finally {
      source.disabled = pak.disabled = false;
    }
  }

  function queue(slot) {
    for (const [previous, name] of pending) {
      if (name === map.value) pending.delete(previous);
    }
    pending.set(slot, map.value);
    renderPending();
  }

  source.onchange = pak.onchange = inspect;
  $("assign").onclick = () => queue(Number(road.value));
  first.onclick = () => {
    const slot = slots[0];
    road.value = String(slot.slot);
    queue(slot.slot);
    status.textContent = `First encounter set at ${slot.road}.`;
  };
  $("random").onclick = () => {
    const placed = new Set([...slots.map(slot => slot.place), ...pending.values()]);
    const remaining = customMaps.filter(name => !placed.has(name));
    const candidates = slots.filter(slot => /^PLACE_(?:0[1-9]|1\d|2[0-2])$/.test(slot.place) && !pending.has(slot.slot));
    if (!remaining.length) {
      status.textContent = "All custom POIs from this PAK already have an assignment.";
      return;
    }
    if (!candidates.length) {
      status.textContent = "There are no unassigned stock slots left for random placement.";
      return;
    }
    for (let i = candidates.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
    }
    const count = Math.min(remaining.length, candidates.length);
    for (let i = 0; i < count; i++) pending.set(candidates[i].slot, remaining[i]);
    renderPending();
    status.textContent = `Assigned ${count} custom POI${count === 1 ? "" : "s"} at random${count < remaining.length ? ". Some custom POIs still need a slot" : ""}.`;
  };
  output.onclick = async () => {
    const filename = source.files[0].name;
    output.disabled = source.disabled = pak.disabled = true;
    try {
      const assignments = Array.from(pending, ([slot, place]) => ({slot, place}));
      const {bytes} = await request("edit-save", {assignments});
      downloadBinary(bytes, filename.replace(/\.sav$/i, "") + ".edited.sav");
      status.textContent = `Edited copy downloaded. With the game closed, back up ${filename} and replace it with the edited copy using the original filename. Keep the custom PAK installed.`;
    } catch (error) {
      status.textContent = error.message;
    } finally {
      source.disabled = pak.disabled = false;
      renderPending();
    }
  };
  $("close").onclick = () => dialog.close();
  $("open").onclick = () => dialog.showModal();
  $("open").hidden = false;
}

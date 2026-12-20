window.poiSpawnSummary = function ({lootAdded, objectsAdded = {}}) {
  const {cars, trailers, vending, secrets, notes = []} = objectsAdded;
  const counts = [[lootAdded, "loot item"], [cars, "car"], [trailers, "trailer"],
    [vending, "vending machine"], [secrets, "buried secret"]]
    .filter(([count]) => count > 0)
    .map(([count, label]) => count + " " + label + (count === 1 ? "" : "s"));
  return [counts.length ? "Added " + counts.join(", ") : "No new placements", ...notes].join(". ");
};

function placementIssues(issues, dialog, focus) {
  const list = document.createElement("ul");
  for (const issue of issues) {
    const row = document.createElement("li");
    const label = "#" + issue.index + " · " + issue.reason + " · " + issue.asset;
    if (focus && issue.id) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "placement-issue";
      button.textContent = label;
      button.title = "Select in scene";
      button.onclick = () => { dialog.close(); focus(issue.id); };
      row.append(button);
    } else row.textContent = label;
    list.append(row);
  }
  return list;
}

window.setupInspection = function (api, chooseArea, primary, focus, status, getCamera) {
  const open = document.getElementById("inspect-game");
  const dialog = document.getElementById("inspection");
  const field = name => document.getElementById("inspection-" + name);
  const launch = field("launch"), message = field("message"), view = field("view");
  const omit = field("omit"), light = field("light"), report = field("report");
  const mode = field("mode"), road = field("road"), choose = field("choose");
  let preparing = false, project, target, camera;
  const survival = () => mode.value === "survival";
  function updateControls() {
    field("fly").hidden = survival();
    field("survival").hidden = !survival();
    for (const control of [launch, field("close"), view, light, omit, mode, road, choose]) control.disabled = preparing;
    if (!road.value) {
      road.disabled = true;
      if (survival()) launch.disabled = true;
    }
    launch.textContent = survival() ? "Launch survival" : "Launch preview";
  }
  mode.onchange = () => { message.textContent = ""; updateControls(); };
  choose.onclick = async () => {
    preparing = true;
    updateControls();
    message.textContent = "Reading road approaches…";
    try {
      const result = await api.choose_test_save();
      message.textContent = "";
      if (result.cancelled) return;
      if (result.error) throw new Error(result.error);
      choose.textContent = "Change save · " + result.name;
      road.replaceChildren(...result.roads.map(row => new Option(row.road + " · ~" + row.distance + " m", row.slot)));
    } catch (error) {
      message.textContent = error.message;
    } finally {
      preparing = false;
      updateControls();
    }
  };

  async function watch() {
    try {
      const result = await api.inspection_status();
      if (result.running) {
        setTimeout(watch, 1400);
        return;
      }
      if (result.exitCode) status("Game preview exited with code " + result.exitCode + ".");
      else status("Game preview closed. Press F6 to test your edits.");
    } catch (error) {
      status(error.message);
    }
    open.disabled = false;
    open.textContent = "Test in Game";
  }

  open.hidden = false;
  open.onclick = () => chooseArea("Test area", (copy,center) => {
    project = copy;
    const id = primary()?.id;
    target = project.objects.find(o => o.id === id);
    camera = getCamera();
    if (camera) { camera.x -= center.x; camera.y -= center.y; }
    field("project").textContent = project.name + " · " + project.objects.length + " placements";
    const selected = view.querySelector('[value="selection"]');
    selected.disabled = !target;
    view.querySelector('[value="camera"]').disabled = !camera;
    if (view.selectedOptions[0].disabled) view.value = "overview";
    omit.checked = false;
    report.replaceChildren();
    message.textContent = "";
    updateControls();
    dialog.showModal();
  });
  field("close").onclick = () => dialog.close();
  dialog.addEventListener("cancel", event => { if (preparing) event.preventDefault(); });
  launch.onclick = async () => {
    preparing = true;
    updateControls();
    report.replaceChildren();
    message.textContent = "Building the map and preparing a temporary game copy…";
    try {
      const result = await api.test_in_game(project, {
        view:view.value, light:light.value, omitUnsupported:omit.checked, target:target ?? null, camera,
        survival:survival(), slot:Number(road.value)
      });
      if (result.error) throw new Error(result.error);
      const map = result.maps[0];
      if (map.error) {
        message.textContent = map.error;
        if (map.unsupported?.length) report.append(placementIssues(map.unsupported, dialog, focus));
        return;
      }
      dialog.close();
      open.disabled = true;
      open.textContent = "Preview running";
      const skipped = map.unsupported?.length || 0;
      const where = result.road ? " · " + result.road + " · ~" + result.distance + " m away · " +
        window.poiSpawnSummary(result) : "";
      status("Launching " + map.name + where + (skipped ? " · " + skipped + " skipped" : "") + " · Alt+F4 closes the game preview");
      setTimeout(watch, 1400);
    } catch (error) {
      message.textContent = error.message;
    } finally {
      preparing = false;
      updateControls();
    }
  };
};

window.setupPoiExport = function (request, chooseArea, useExport, focus) {
  const $ = id => document.getElementById("pak-export-" + id);
  const open = document.getElementById("export-pak");
  const dialog = $("dialog"), status = $("status"), report = $("report");
  const options = () => ({omitUnsupported: $("omit").checked, preserveSlots: $("preserve").checked});
  let projects = [], busy = false, ready = false;

  function updateButtons() {
    for (const id of ["add", "check", "omit", "preserve", "close"]) $(id).disabled = busy;
    for (const button of $("projects").querySelectorAll("button")) button.disabled = busy;
    $("write").disabled = busy || !ready;
  }

  function invalidate() {
    ready = false;
    status.textContent = "";
    report.replaceChildren();
    $("find").hidden = true;
    renderProjects();
    updateButtons();
  }

  function renderProjects() {
    const known = new Set(["BP_ItemSpawner_C", "BP_SandSecret_Spawner_C", "BP_NewCarSpawner_C",
      "BP_TrailerSpawner_C", "BP_ObjectSpawner_Vending_C"]);
    const assets = new Map(window.stockCatalog.assets.filter(a => a.category === "Spawn points").map(a => [a.id,a.name]));
    const blocked = new Set();
    for (const project of projects) {
      const originals = new Map((poiStock.get(project.stockTile)?.placements ?? []).map(o => [o.stockRef,o]));
      for (const obj of project.objects) {
        if (!assets.has(obj.asset) || known.has(obj.asset.split(".").pop())) continue;
        const original = originals.get(obj.stockRef);
        if (original?.asset === obj.asset && ["x","y","z","yaw","pitch","roll","scale","scaleX","scaleY","scaleZ"]
          .every(k => (obj[k] ?? (k.startsWith("scale") ? 1 : 0)) === (original[k] ?? (k.startsWith("scale") ? 1 : 0)))) continue;
        blocked.add(assets.get(obj.asset));
      }
    }
    const warning = document.getElementById("pak-spawn-warning");
    warning.hidden = !blocked.size;
    warning.textContent = blocked.size ? "Project-only spawn points include " + [...blocked].join(", ") +
      ". Run Check export to locate them." : "";
    $("projects").replaceChildren(...projects.map((project, index) => {
      const row = document.createElement("li");
      row.append(project.name);
      function action(label, run) {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = label;
        button.onclick = () => { run(); invalidate(); };
        row.append(button);
      }
      if (index) action("Move up", () => {
        [projects[index - 1], projects[index]] = [projects[index], projects[index - 1]];
      });
      if (index < projects.length - 1) action("Move down", () => {
        [projects[index], projects[index + 1]] = [projects[index + 1], projects[index]];
      });
      if (project !== activeProject || projects.length > 1) action("Remove", () => projects.splice(index, 1));
      return row;
    }));
  }

  function renderReport(result) {
    const list = document.createElement("ul");
    for (const map of result.maps) {
      const row = document.createElement("li");
      row.textContent = map.slot + " · " + map.name + " · " +
        (map.error ?? (map.meshes + " meshes" + (map.roads ? " including " + map.roads + " roads" : "") +
          (map.spawners ? ", " + map.spawners + " spawners" : "") + ", " + map.retained + " original actors retained"));
      if (map.unsupported?.length) {
        const details = document.createElement("details");
        const summary = document.createElement("summary");
        summary.textContent = map.unsupported.length + (map.error ? " unsupported" : " omitted") + " placements";
        const active = projects.includes(activeProject) && map.name === activeProject.name.trim();
        const issues = placementIssues(map.unsupported, dialog, active ? focus : null);
        details.append(summary, issues);
        row.append(details);
      }
      list.append(row);
    }
    report.replaceChildren(list);
  }

  async function run(check) {
    busy = true;
    updateButtons();
    status.textContent = check ? "Checking maps and installed PAKs…" : "Preparing playable PAK…";
    try {
      const result = await request(projects, options(), check);
      if (result.error) throw new Error(result.error);
      if (result.cancelled) {
        status.textContent = "Export cancelled.";
        return;
      }
      renderReport(result);
      ready = result.ready;
      if (result.path) {
        status.textContent = "Saved " + result.path + ". With the game closed, copy it beside the stock PAK. Controller: " + result.controller;
        $("find").hidden = false;
      } else {
        status.textContent = ready ? "Ready to export. Controller: " + result.controller : "Resolve the issues below, then check again.";
      }
    } catch (error) {
      ready = false;
      status.textContent = error.message;
    } finally {
      busy = false;
      updateButtons();
    }
  }

  let activeProject;
  open.onclick = () => chooseArea("Check area", project => {
    activeProject = structuredClone(project);
    projects = [activeProject];
    invalidate();
    dialog.showModal();
  });
  open.hidden = false;
  $("add").onclick = () => $("files").click();
  $("files").onchange = async () => {
    busy = true;
    updateButtons();
    try {
      const inputs = Array.from($("files").files);
      const added = await Promise.all(inputs.map(async file => window.poiProject.parse((await file.text()).replace(/^\uFEFF/, ""))));
      projects.push(...added);
      invalidate();
    } catch (error) {
      status.textContent = error.message;
    } finally {
      $("files").value = "";
      busy = false;
      updateButtons();
    }
  };
  $("omit").onchange = $("preserve").onchange = invalidate;
  $("check").onclick = () => run(true);
  $("write").onclick = () => run(false);
  $("close").onclick = () => dialog.close();
  $("find").onclick = () => {
    dialog.close();
    useExport();
  };
  dialog.addEventListener("cancel", event => { if (busy) event.preventDefault(); });
};

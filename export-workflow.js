window.setupPoiExport = function (request, currentProject, useExport) {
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
        (map.error ?? (map.meshes + " meshes, " + map.retained + " original actors retained"));
      if (map.unsupported?.length) {
        const details = document.createElement("details");
        const summary = document.createElement("summary");
        summary.textContent = map.unsupported.length + (map.error ? " unsupported" : " omitted") + " placements";
        const issues = document.createElement("ul");
        for (const issue of map.unsupported) {
          const line = document.createElement("li");
          line.textContent = "#" + issue.index + " · " + issue.reason + " · " + issue.asset;
          issues.append(line);
        }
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
  open.onclick = () => {
    activeProject = structuredClone(currentProject());
    projects = [activeProject];
    invalidate();
    dialog.showModal();
  };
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

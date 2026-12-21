const runtimeURL = "https://cdn.jsdelivr.net/pyodide/v0.28.3/full/";
const pythonFiles = [
  "playable_pak.py", "cooked_properties.py", "PakKit.py", "stock_reader.py",
  "BadgerGeometry.py", "build_catalog.py", "build_previews.py", "build_scene_meshes.py",
  "build_stock_tiles.py", "stock_materials.py", "save_pois.py", "save_loot.py", "save_objects.py", "road_export.py",
];
const previewFiles = [
  "catalog.js", "scene-meshes.js", "scene-materials.js", "stock-tiles.js",
  "stock-pois.js", "asset-previews.js",
];
const stockPak = "UnderTheSandREDUX-WindowsNoEditor.pak";
let python;

function progress(message) {
  postMessage({progress: message});
}

async function mount(files) {
  progress("Starting the local game reader…");
  importScripts(`${runtimeURL}pyodide.js`);
  python = await loadPyodide({indexURL: runtimeURL});
  const fs = python.FS;
  for (const path of ["/game", "/preview", "/export", "/save-input"]) fs.mkdir(path);
  fs.mount(fs.filesystems.WORKERFS, {blobs: files}, "/game");
  await Promise.all(pythonFiles.map(async name => {
    const source = await fetch(new URL(`../Desktop/${name}${self.location.search}`, self.location));
    if (!source.ok) throw new Error(`Could not load the game reader (${source.status}).`);
    fs.writeFile(name, await source.text());
  }));
}

async function prepareAssets() {
  progress("Loading the texture and thumbnail tools…");
  await python.loadPackage("pillow");
  python.runPython(`
from pathlib import Path
from PakKit import read_base_assets
import build_catalog
build_catalog.HERE = Path('/preview')
build_catalog.path = Path('/game/${stockPak}')
read_base_assets(build_catalog.path, {})
`);
  const stages = [
    ["Indexing stock buildings, props and spawners…", "build_catalog"],
    ["Reading 3D meshes and textures…", "build_scene_meshes"],
    ["Preparing stock tiles and POIs…", "build_stock_tiles"],
    ["Rendering library thumbnails…", "build_previews"],
  ];
  for (const [message, module] of stages) {
    progress(message);
    python.runPython(`import ${module}\n${module}.generate()`);
  }
  const fs = python.FS;
  const atlasName = fs.analyzePath("/preview/asset-previews.webp").exists
    ? "asset-previews.webp" : "asset-previews.png";
  return [...previewFiles, atlasName].map(name => {
    const path = `/preview/${name}`;
    const bytes = fs.readFile(path);
    fs.unlink(path);
    return {name, bytes};
  });
}

function exportPak(projects, options, check) {
  const fs = python.FS;
  fs.writeFile("projects.json", JSON.stringify({projects, options, check}));
  try {
    const result = JSON.parse(python.runPython(`
import json
from pathlib import Path
from playable_pak import build_playable_pak, OUTPUT
job = json.loads(Path('projects.json').read_text(encoding='utf-8'))
json.dumps(build_playable_pak(Path('/game/${stockPak}'), job['projects'],
                              None if job['check'] else Path('/export') / OUTPUT,
                              omit_unsupported=job['options']['omitUnsupported'],
                              preserve_slots=job['options']['preserveSlots'],
                              expected_sha256=job['options'].get('expectedSha256')))
`));
    if (!result.path) return {result};
    const bytes = fs.readFile(result.path);
    fs.unlink(result.path);
    return {result, bytes};
  } finally {
    fs.unlink("projects.json");
  }
}

function inspectSave(save, pak) {
  if (save.size > 64 * 1024 * 1024) throw new Error("The selected save is too large.");
  const fs = python.FS;
  const blobs = [{name: "game.sav", data: save}];
  if (pak) blobs.push({name: "custom.pak", data: pak});
  fs.mount(fs.filesystems.WORKERFS, {blobs}, "/save-input");
  try {
    return JSON.parse(python.runPython(`
import json
from pathlib import Path
from save_pois import inspect_world, inspect_with_pak
prepared_test = None
save_original = Path('/save-input/game.sav').read_bytes()
stock_path = Path('/game/${stockPak}')
save_inspection = (inspect_with_pak(save_original, stock_path, Path('/save-input/custom.pak'))
                   if ${pak ? "True" : "False"} else {"atlas": inspect_world(save_original, stock_path)})
save_maps = [row['slot'] for row in save_inspection.get('maps', [])]
json.dumps(save_inspection)
`));
  } finally {
    fs.unmount("/save-input");
  }
}

function editSave(assignments, pak) {
  const fs = python.FS;
  fs.writeFile("assignments.json", JSON.stringify(assignments));
  fs.mount(fs.filesystems.WORKERFS, {blobs: [{name: "custom.pak", data: pak}]}, "/save-input");
  try {
    const summary = JSON.parse(python.runPython(`
from save_loot import prepare_save
assignments = json.loads(Path('assignments.json').read_text(encoding='utf-8'))
objects_added = {}
edited, added = prepare_save(save_original, Path('/game/${stockPak}'), Path('/save-input/custom.pak'),
                             assignments, save_maps, report=objects_added)
Path('/export/modified.sav').write_bytes(edited)
json.dumps(dict(lootAdded=added, objectsAdded=objects_added))
`));
    const bytes = fs.readFile("/export/modified.sav");
    fs.unlink("/export/modified.sav");
    return {bytes, ...summary};
  } finally {
    fs.unmount("/save-input");
    fs.unlink("assignments.json");
  }
}

function playtestBundle(data) {
  if (data.action === "bundle" && data.pak.size > 256 * 1024 * 1024) throw new Error("Use the Windows app to bundle a PAK larger than 256 MB.");
  const fs = python.FS;
  const output = "/export/playtest.zip";
  fs.mount(fs.filesystems.WORKERFS, {blobs: [{name: "custom.pak", data: data.pak}]}, "/save-input");
  try {
    if (data.action === "bundle") {
      python.runPython(`prepared_test.write(Path('${output}'), Path('/save-input/custom.pak'))`);
      return {bytes: fs.readFile(output)};
    }
    fs.writeFile("bundle.json", JSON.stringify({
      save: data.saveName, pak: data.pak.name, place: data.place, assignments: data.assignments, onFoot:data.onFoot===true,
    }));
    const result = JSON.parse(python.runPython(`
from save_pois import prepare_playtest
prepared_test = None
job = json.loads(Path('bundle.json').read_text(encoding='utf-8'))
prepared_test = prepare_playtest(save_original, Path('/game/${stockPak}'),
                                Path('/save-input/custom.pak'), job['save'], job['pak'],
                                job['place'], job['assignments'], on_foot=job['onFoot'])
json.dumps(dict(prepared_test.summary, card=prepared_test.card))
`));
    return result;
  } finally {
    fs.unmount("/save-input");
    for (const path of ["bundle.json", output]) {
      if (fs.analyzePath(path).exists) fs.unlink(path);
    }
  }
}

onmessage = async ({data}) => {
  try {
    if (data.action === "load") {
      await mount(data.files);
      const assets = data.cached ? null : await prepareAssets();
      postMessage({id: data.id, assets}, assets?.map(file => file.bytes.buffer) ?? []);
    } else if (data.action === "export") {
      const {result, bytes} = exportPak(data.projects, data.options, data.check);
      postMessage({id: data.id, result, bytes}, bytes ? [bytes.buffer] : []);
    } else if (data.action === "inspect-world") {
      postMessage({id: data.id, ...inspectSave(data.save, null)});
    } else if (data.action === "inspect-save") {
      postMessage({id: data.id, ...inspectSave(data.save, data.pak)});
    } else if (data.action === "edit-save") {
      const result = editSave(data.assignments, data.pak);
      postMessage({id: data.id, ...result}, [result.bytes.buffer]);
    } else if (data.action === "bundle" || data.action === "prepare-test") {
      const result = playtestBundle(data);
      postMessage({id: data.id, ...result}, result.bytes ? [result.bytes.buffer] : []);
    }
  } catch (error) {
    const message = error.message?.trim().split("\n").filter(Boolean).at(-1) || String(error);
    postMessage({id: data.id, error: message});
  }
};

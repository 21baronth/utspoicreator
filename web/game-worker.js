const runtimeURL = "https://cdn.jsdelivr.net/pyodide/v0.28.3/full/";
const pythonFiles = [
  "playable_pak.py", "cooked_properties.py", "PakKit.py", "stock_reader.py",
  "BadgerGeometry.py", "build_catalog.py", "build_previews.py", "build_scene_meshes.py",
  "build_stock_tiles.py", "stock_materials.py",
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
  for (const path of ["/game", "/preview", "/export"]) fs.mkdir(path);
  fs.mount(fs.filesystems.WORKERFS, {blobs: files}, "/game");
  await Promise.all(pythonFiles.map(async name => {
    const source = await fetch(new URL(`../Desktop/${name}`, self.location));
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

function exportPak(projects) {
  const fs = python.FS;
  fs.writeFile("projects.json", JSON.stringify(projects));
  try {
    const result = JSON.parse(python.runPython(`
import json
from pathlib import Path
from playable_pak import build_playable_pak, OUTPUT
projects = json.loads(Path('projects.json').read_text(encoding='utf-8'))
json.dumps(build_playable_pak(Path('/game/${stockPak}'), projects, Path('/export') / OUTPUT))
`));
    const bytes = fs.readFile(result.path);
    fs.unlink(result.path);
    return {result, bytes};
  } finally {
    fs.unlink("projects.json");
  }
}

onmessage = async ({data}) => {
  try {
    if (data.action === "load") {
      await mount(data.files);
      const assets = data.cached ? null : await prepareAssets();
      postMessage({id: data.id, assets}, assets?.map(file => file.bytes.buffer) ?? []);
    } else if (data.action === "export") {
      const {result, bytes} = exportPak(data.projects);
      postMessage({id: data.id, result, bytes}, [bytes.buffer]);
    }
  } catch (error) {
    const message = error.message?.trim().split("\n").filter(Boolean).at(-1) || String(error);
    postMessage({id: data.id, error: message});
  }
};

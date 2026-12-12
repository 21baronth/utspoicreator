import {accessCache, previewKey} from "./preview-cache.js";
import {setupSaveWorkflow} from "./save-workflow.js";

const $ = id => document.getElementById(id);
const setup = $("local-game-dialog");
const status = $("local-game-status");
const setupButtons = [$("choose-game-pak"), $("choose-paks-folder")];
const cancel = $("cancel-game-load");
const stockName = "UnderTheSandREDUX-WindowsNoEditor.pak";
const variables = new Map([
  ["catalog.js", "stockCatalog"], ["scene-meshes.js", "poiMeshes"],
  ["scene-materials.js", "poiMaterials"], ["stock-tiles.js", "stockTiles"],
  ["stock-pois.js", "stockPois"], ["asset-previews.js", "assetPreviews"],
]);
let worker;
let nextJob = 0;
let pending;

function stopWorker(error) {
  worker?.terminate();
  worker = null;
  pending?.reject(error);
  pending = null;
}

function request(action, parameters) {
  if (!worker) {
    worker = new Worker(new URL("./game-worker.js", import.meta.url));
    worker.onmessage = ({data}) => {
      if (data.progress) {
        status.textContent = data.progress;
        return;
      }
      if (!pending || pending.id !== data.id) return;
      const {resolve, reject} = pending;
      pending = null;
      if (data.error) reject(new Error(data.error));
      else resolve(data);
    };
    worker.onerror = event => stopWorker(new Error(event.message || "The local game reader stopped."));
  }
  return new Promise((resolve, reject) => {
    if (pending) {
      reject(new Error("A game reader operation is already running."));
      return;
    }
    const id = ++nextJob;
    pending = {id, resolve, reject};
    worker.postMessage({id, action, ...parameters});
  });
}

function chooseProjects() {
  return new Promise(resolve => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json";
    input.multiple = true;
    input.hidden = true;
    document.body.append(input);
    const finish = () => {
      const files = Array.from(input.files);
      input.remove();
      resolve(files);
    };
    input.addEventListener("change", finish, {once: true});
    input.addEventListener("cancel", finish, {once: true});
    input.click();
  });
}

async function exportPak(project, combine) {
  const projects = [project];
  if (combine) {
    const files = await chooseProjects();
    if (!files.length) return {cancelled: true};
    for (const file of files) projects.push(window.poiProject.parse(await file.text()));
  }
  $("status").textContent = "Building playable PAK…";
  const {result, bytes} = await request("export", {projects});
  const filename = result.path.split("/").at(-1);
  downloadBinary(bytes, filename);
  return {...result, path: filename};
}

function downloadBinary(bytes, filename) {
  const url = URL.createObjectURL(new Blob([bytes], {type: "application/octet-stream"}));
  const download = document.createElement("a");
  download.href = url;
  download.download = filename;
  document.body.append(download);
  download.click();
  download.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

async function prepareThumbnails(files, {columns, rows}) {
  const png = files.has("asset-previews.png");
  const bytes = files.get(png ? "asset-previews.png" : "asset-previews.webp");
  if (!bytes?.length || !columns || !rows) return () => null;
  const url = URL.createObjectURL(new Blob([bytes], {type: png ? "image/png" : "image/webp"}));
  const atlas = new Image();
  atlas.src = url;
  try {
    await atlas.decode();
  } catch {
    return () => null;
  } finally {
    URL.revokeObjectURL(url);
  }
  const width = atlas.naturalWidth / columns;
  const height = atlas.naturalHeight / rows;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) return () => null;
  const cell = document.createElement("canvas");
  cell.width = width;
  cell.height = height;
  const ctx = cell.getContext("2d");
  if (!ctx) return () => null;
  const thumbnails = new Map();
  return index => {
    if (!Number.isInteger(index) || index < 0 || index >= columns * rows) return null;
    if (!thumbnails.has(index)) {
      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(atlas, (index % columns) * width, Math.floor(index / columns) * height,
        width, height, 0, 0, width, height);
      thumbnails.set(index, cell.toDataURL("image/png"));
    }
    return thumbnails.get(index);
  };
}

async function startEditor(files) {
  const byName = new Map(files.map(file => [file.name, file.bytes]));
  const decode = new TextDecoder();
  for (const [name, binding] of variables) {
    const prefix = `window.${binding} = `;
    const source = decode.decode(byName.get(name)).trim();
    if (!source.startsWith(prefix) || !source.endsWith(";")) throw new Error(`Invalid generated ${name}.`);
    window[binding] = JSON.parse(source.slice(prefix.length, -1));
  }
  window.poiThumbnail = await prepareThumbnails(byName, window.assetPreviews);
  window.poiBrowserExport = exportPak;
  for (const script of $("editor-scripts").content.querySelectorAll("script[src]")) {
    const src = script.getAttribute("src");
    if (variables.has(src)) continue;
    await new Promise((resolve, reject) => {
      const tag = document.createElement("script");
      const url = new URL(src, document.baseURI);
      // An older cached page may still reference the unversioned bootstrap.
      url.search = new URL(import.meta.url).search || "?rev=20261212";
      tag.src = url;
      tag.onload = resolve;
      tag.onerror = () => reject(new Error(`Could not load ${src}.`));
      document.head.append(tag);
    });
  }
  // The existing viewport measures its layout on startup. Fit it again after the dialog closes.
  setup.close();
  setupSaveWorkflow(request, downloadBinary);
  $("fit").click();
}

async function load(files) {
  const candidates = files.filter(file => file.name === stockName);
  if (candidates.length !== 1) {
    status.textContent = `Select one copy of ${stockName}.`;
    return;
  }
  const [stock] = candidates;
  const stockPath = stock.webkitRelativePath || stock.name;
  const folder = stockPath.slice(0, -stock.name.length);
  const paks = files.flatMap(file => {
    const path = file.webkitRelativePath || file.name;
    return path.startsWith(folder) && file.name.toLowerCase().endsWith(".pak")
      ? [{name: path.slice(folder.length), data: file}] : [];
  });
  if (new Set(paks.map(file => file.name.toLowerCase())).size !== paks.length) {
    status.textContent = "Select a single Paks folder so the game archive names are unique.";
    return;
  }
  setupButtons.forEach(button => button.disabled = true);
  status.textContent = "Checking the local preview cache…";
  try {
    const key = await previewKey(stock);
    const cached = await accessCache(key).catch(() => null);
    cancel.hidden = false;
    const {assets} = await request("load", {files: paks, cached: Boolean(cached)});
    status.textContent = "Opening the editor…";
    await startEditor(cached ?? assets);
    if (assets) void accessCache(key, assets).catch(() => null);
  } catch (error) {
    stopWorker(error);
    status.textContent = error.name === "AbortError" ? "Load cancelled." : error.message;
  } finally {
    cancel.hidden = true;
    setupButtons.forEach(button => button.disabled = false);
  }
}

for (const [button, input] of [[setupButtons[0], $("local-pak-files")], [setupButtons[1], $("local-pak-folder")]]) {
  button.onclick = () => input.click();
  input.onchange = () => {
    const files = Array.from(input.files);
    input.value = "";
    if (files.length) void load(files);
  };
}
cancel.onclick = () => stopWorker(new DOMException("Load cancelled.", "AbortError"));
setup.addEventListener("cancel", event => event.preventDefault());
setup.showModal();

export function storedGameSource(action, handle) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("uts-poi-game-source", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("settings");
    open.onerror = () => reject(open.error);
    open.onblocked = () => reject(new Error("The saved game selection is unavailable."));
    open.onsuccess = () => {
      const db = open.result;
      const transaction = db.transaction("settings", action === "read" ? "readonly" : "readwrite");
      const settings = transaction.objectStore("settings");
      let request;
      try {
        if (action === "write") request = settings.put(handle, "game");
        else if (action === "forget") request = settings.delete("game");
        else request = settings.get("game");
      } catch (error) {
        db.close();
        reject(error);
        return;
      }
      transaction.oncomplete = () => {
        db.close();
        resolve(request.result);
      };
      transaction.onabort = () => {
        db.close();
        reject(transaction.error ?? new Error("Could not access the saved game selection."));
      };
    };
  });
}

export async function readGameSource(handle, stockName) {
  if (handle.kind === "file") {
    if (handle.name !== stockName) throw new Error(`Select ${stockName}.`);
    return [{name: handle.name, data: await handle.getFile()}];
  }
  const stock = await handle.getFileHandle(stockName).catch(error => {
    if (error.name === "NotFoundError") throw new Error(`Choose the Paks folder that directly contains ${stockName}.`);
    throw error;
  });
  const files = [{name: stock.name, data: await stock.getFile()}];
  async function collect(directory, prefix = "") {
    for await (const entry of directory.values()) {
      if (entry.kind === "directory") await collect(entry, `${prefix}${entry.name}/`);
      else if (entry.name.toLowerCase().endsWith(".pak") && (prefix || entry.name !== stockName)) {
        files.push({name: `${prefix}${entry.name}`, data: await entry.getFile()});
      }
    }
  }
  await collect(handle);
  return files;
}

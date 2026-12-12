const cacheVersion = 2;

export async function previewKey(file) {
  const footer = await file.slice(-221).arrayBuffer();
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", footer));
  return `${cacheVersion}:${file.size}:${Array.from(digest, n => n.toString(16).padStart(2, "0")).join("")}`;
}

export function accessCache(key, assets) {
  return new Promise(resolve => {
    const open = indexedDB.open("uts-poi-previews", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("assets");
    open.onerror = () => resolve(null);
    open.onblocked = () => resolve(null);
    open.onsuccess = () => {
      const db = open.result;
      const transaction = db.transaction("assets", assets ? "readwrite" : "readonly");
      const store = transaction.objectStore("assets");
      // Replacing the single cached game avoids retaining successive game builds.
      const request = assets ? store.put({key, assets}, "latest") : store.get("latest");
      transaction.oncomplete = () => {
        const record = request.result;
        db.close();
        resolve(record?.key === key ? record.assets : null);
      };
      transaction.onabort = transaction.onerror = () => {
        db.close();
        resolve(null);
      };
    };
  });
}

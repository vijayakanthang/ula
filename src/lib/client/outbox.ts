import type { Trip } from "@/lib/domain/model";
export type Pending = {
  op: string;
  owner: string;
  id: string;
  revision: number;
  patch: Partial<Trip>;
  time: number;
};
export function canQueue(patch: Partial<Trip>) {
  return Object.keys(patch).every((k) =>
    [
      "messages",
      "items",
      "notes",
      "stops",
      "photos",
      "expenses",
      "personal",
    ].includes(k),
  );
}
export function overlay(trip: Trip, queue: Pending[]) {
  return queue
    .filter((row) => row.id === trip.id)
    .reduce((view, row) => ({ ...view, ...row.patch }), trip);
}
function open() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open("ula-edits", 1);
    req.onupgradeneeded = () =>
      req.result.createObjectStore("outbox", { keyPath: "op" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
export async function outbox(owner: string, change?: Pending | string) {
  const db = await open();
  try {
    return await new Promise<Pending[]>((resolve, reject) => {
      const tx = db.transaction("outbox", change ? "readwrite" : "readonly"),
        store = tx.objectStore("outbox");
      if (typeof change === "string") store.delete(change);
      else if (change) store.put(change);
      const rows = store.getAll();
      tx.oncomplete = () =>
        resolve(
          rows.result
            .filter((row: Pending) => row.owner === owner)
            .sort((a, b) => a.time - b.time),
        );
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

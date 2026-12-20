const databaseName = "parya.proposal-drafts";
const storeName = "drafts";

function openDraftDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    let blocked = false;
    const request = indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => { request.result.createObjectStore(storeName); };
    request.onerror = () => reject(request.error);
    request.onblocked = () => {
      blocked = true;
      reject(new DOMException("Proposal draft storage is busy.", "InvalidStateError"));
    };
    request.onsuccess = () => {
      if (blocked) request.result.close();
      else resolve(request.result);
    };
  });
}

function readLegacyDraft(key: string): string | null {
  try { return localStorage.getItem(key); }
  catch { return null; }
}

async function transact<T>(key: string, mode: IDBTransactionMode, run: (stored: string | undefined, store: IDBObjectStore) => T): Promise<T> {
  const db = await openDraftDatabase();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(storeName, mode);
      const store = transaction.objectStore(storeName);
      let result: T;
      transaction.oncomplete = () => resolve(result);
      transaction.onabort = () => reject(transaction.error ?? new DOMException("Proposal draft transaction was aborted.", "AbortError"));
      const request = store.get(key);
      request.onsuccess = () => {
        try {
          const stored: unknown = request.result;
          if (stored !== undefined && typeof stored !== "string") {
            throw new DOMException("The saved proposal draft is not readable.", "DataError");
          }
          result = run(stored, store);
        } catch (error) {
          reject(error);
          transaction.abort();
        }
      };
    });
  } finally {
    db.close();
  }
}

export function readRouteFirstDraft(key: string): Promise<string | null> {
  return transact(key, "readonly", (stored) => stored ?? readLegacyDraft(key));
}

export async function writeRouteFirstDraft(key: string, expected: string | null, next: string): Promise<boolean> {
  const result = await transact(key, "readwrite", (stored, store) => {
    if (stored === next) return "unchanged";
    if ((stored ?? readLegacyDraft(key)) !== expected) return "conflict";
    store.put(next, key);
    return "written";
  });
  if (result === "written") notifyDraftChange(key);
  return result !== "conflict";
}

let watchedChannel: BroadcastChannel | undefined;
let channelWatchers = 0;

function openNotificationChannel(): BroadcastChannel | undefined {
  try { return new BroadcastChannel(databaseName); }
  catch { return undefined; }
}

function notifyDraftChange(key: string): void {
  const channel = watchedChannel ?? openNotificationChannel();
  try { channel?.postMessage(key); }
  catch { /* Saving is complete even if the notification cannot be sent. */ }
  finally { if (channel !== watchedChannel) channel?.close(); }
}

export function watchRouteFirstDraft(key: string, onChange: () => void): () => void {
  const channel = watchedChannel ??= openNotificationChannel();
  const onMessage = (event: MessageEvent) => { if (event.data === key) onChange(); };
  const onStorage = (event: StorageEvent) => { if (event.key === key || event.key === null) onChange(); };
  if (channel) {
    channelWatchers += 1;
    channel.addEventListener("message", onMessage);
  }
  window.addEventListener("storage", onStorage);
  window.addEventListener("focus", onChange);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener("focus", onChange);
    if (channel) {
      channel.removeEventListener("message", onMessage);
      channelWatchers -= 1;
      if (!channelWatchers) {
        channel.close();
        watchedChannel = undefined;
      }
    }
  };
}

import type { SpendingBreakdown } from "./services";
import type { ScanEngine } from "./scan-session";
import type { AuditReport } from "./types";

const SNAP_KEY = "yc_checkout_snapshot";
const DB_NAME = "yc_checkout";
const STORE = "files";

export interface CheckoutSnapshot {
  report: AuditReport;
  spending: SpendingBreakdown | null;
  engine: ScanEngine;
  failed: string[];
}

export function parseCheckoutSnapshot(raw: string): CheckoutSnapshot | null {
  try {
    const parsed = JSON.parse(raw) as Partial<CheckoutSnapshot>;
    if (!parsed?.report || !Array.isArray(parsed.report.subscriptions)) return null;
    if (parsed.engine !== "local" && parsed.engine !== "claude") return null;
    return {
      report: parsed.report,
      spending: parsed.spending ?? null,
      engine: parsed.engine,
      failed: Array.isArray(parsed.failed) ? parsed.failed.filter((name) => typeof name === "string") : [],
    };
  } catch {
    return null;
  }
}

export function saveCheckoutSnapshot(snapshot: CheckoutSnapshot): void {
  try {
    sessionStorage.setItem(SNAP_KEY, JSON.stringify(snapshot));
  } catch {
    /* quota or private mode */
  }
}

export function loadCheckoutSnapshot(): CheckoutSnapshot | null {
  try {
    const raw = sessionStorage.getItem(SNAP_KEY);
    if (!raw) return null;
    return parseCheckoutSnapshot(raw);
  } catch {
    return null;
  }
}

export function clearCheckoutSnapshot(): void {
  try {
    sessionStorage.removeItem(SNAP_KEY);
  } catch {
    /* ignore */
  }
}

type StoredFile = { name: string; type: string; buffer: ArrayBuffer };

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveCheckoutFiles(files: File[]): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  const payload: StoredFile[] = await Promise.all(
    files.map(async (file) => ({
      name: file.name,
      type: file.type || "application/octet-stream",
      buffer: await file.arrayBuffer(),
    })),
  );
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put({ id: "bundle", files: payload });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function loadCheckoutFiles(): Promise<File[]> {
  if (typeof indexedDB === "undefined") return [];
  const db = await openDb();
  try {
    const row = await new Promise<{ files?: StoredFile[] } | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE, "readonly");
      const req = tx.objectStore(STORE).get("bundle");
      req.onsuccess = () => resolve(req.result as { files?: StoredFile[] } | undefined);
      req.onerror = () => reject(req.error);
    });
    return (row?.files || []).map(
      (file) => new File([file.buffer], file.name, { type: file.type || "application/octet-stream" }),
    );
  } catch {
    return [];
  } finally {
    db.close();
  }
}

export async function clearCheckoutFiles(): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).delete("bundle");
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    /* ignore */
  } finally {
    db.close();
  }
}

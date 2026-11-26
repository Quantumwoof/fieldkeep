import type { InterviewRecord } from "../types";

const DB_NAME = "fieldkeep";
const DB_VERSION = 1;
const STORE = "interviews";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("indexedDB open failed"));
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("indexedDB tx failed"));
    tx.onabort = () => reject(tx.error ?? new Error("indexedDB tx aborted"));
  });
}

export function newInterviewId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `ik_${Date.now()}_${Math.random().toString(16).slice(2)}`;
}

export function createInterview(
  partial: Pick<InterviewRecord, "title" | "rawNotes"> &
    Partial<Pick<InterviewRecord, "fixtureId" | "image">>,
): InterviewRecord {
  const now = new Date().toISOString();
  return {
    id: newInterviewId(),
    createdAt: now,
    updatedAt: now,
    title: partial.title,
    rawNotes: partial.rawNotes,
    fixtureId: partial.fixtureId,
    image: partial.image,
  };
}

export async function saveInterview(record: InterviewRecord): Promise<void> {
  const db = await openDb();
  try {
    const tx = db.transaction(STORE, "readwrite");
    const updated = { ...record, updatedAt: new Date().toISOString() };
    tx.objectStore(STORE).put(updated);
    await txDone(tx);
  } finally {
    db.close();
  }
}

export async function getInterview(id: string): Promise<InterviewRecord | undefined> {
  const db = await openDb();
  try {
    const tx = db.transaction(STORE, "readonly");
    const req = tx.objectStore(STORE).get(id);
    const row = await new Promise<InterviewRecord | undefined>((resolve, reject) => {
      req.onsuccess = () => resolve(req.result as InterviewRecord | undefined);
      req.onerror = () => reject(req.error ?? new Error("get failed"));
    });
    await txDone(tx);
    return row;
  } finally {
    db.close();
  }
}

export async function listInterviews(): Promise<InterviewRecord[]> {
  const db = await openDb();
  try {
    const tx = db.transaction(STORE, "readonly");
    const req = tx.objectStore(STORE).getAll();
    const rows = await new Promise<InterviewRecord[]>((resolve, reject) => {
      req.onsuccess = () => resolve((req.result as InterviewRecord[]) ?? []);
      req.onerror = () => reject(req.error ?? new Error("list failed"));
    });
    await txDone(tx);
    return rows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } finally {
    db.close();
  }
}

export async function deleteInterview(id: string): Promise<void> {
  const db = await openDb();
  try {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).delete(id);
    await txDone(tx);
  } finally {
    db.close();
  }
}

/** Test helper. */
export async function clearAllInterviews(): Promise<void> {
  const db = await openDb();
  try {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).clear();
    await txDone(tx);
  } finally {
    db.close();
  }
}

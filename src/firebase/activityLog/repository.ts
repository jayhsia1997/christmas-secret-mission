import {
  collection,
  doc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  type DocumentReference,
  type Firestore,
  type Transaction,
  type Unsubscribe,
  type WriteBatch,
} from "firebase/firestore";
import { activityLogEntriesFor } from "../../domain/game/activityLogEntriesFor";
import type { ActivityLogAction, ActivityLogEntry } from "../../domain/game/types";
import { fromActivityLogDocument, toActivityLogDocument, type ActivityLogDocument } from "./mapActivityLog";

type ActivityLogWriter = {
  set: (ref: DocumentReference, data: ActivityLogDocument) => unknown;
};

function activityLogCollection(db: Firestore, gameId: string) {
  return collection(db, "games", gameId, "activityLog");
}

function activityLogRef(db: Firestore, gameId: string, entryId: string) {
  return doc(db, "games", gameId, "activityLog", entryId);
}

export function buildActivityLogEntries(
  action: ActivityLogAction,
  meta?: { nowMs?: number; entryId?: string }
): ActivityLogEntry[] {
  return activityLogEntriesFor(action, {
    nowMs: meta?.nowMs ?? Date.now(),
    entryId: meta?.entryId ?? crypto.randomUUID(),
  });
}

export function writeActivityLogEntries(
  writer: ActivityLogWriter,
  db: Firestore,
  gameId: string,
  entries: ActivityLogEntry[]
): void {
  for (const entry of entries) {
    writer.set(activityLogRef(db, gameId, entry.id), toActivityLogDocument(entry));
  }
}

function isWriteBatch(writer: Transaction | WriteBatch): writer is WriteBatch {
  return "commit" in writer;
}

export function appendActivityLogAction(
  writer: Transaction | WriteBatch,
  db: Firestore,
  gameId: string,
  action: ActivityLogAction,
  meta?: { nowMs?: number; entryId?: string }
): ActivityLogEntry[] {
  const entries = buildActivityLogEntries(action, meta);
  writeActivityLogEntries(
    {
      set: (ref, data) => {
        if (isWriteBatch(writer)) {
          writer.set(ref, data);
        } else {
          writer.set(ref, data);
        }
      },
    },
    db,
    gameId,
    entries
  );
  return entries;
}

export function subscribeActivityLog(
  db: Firestore,
  gameId: string,
  onEntries: (entries: ActivityLogEntry[]) => void
): Unsubscribe {
  const source = query(activityLogCollection(db, gameId), orderBy("atMs", "desc"));
  return onSnapshot(source, (snapshot) => {
    onEntries(snapshot.docs.map((item) => fromActivityLogDocument(item.id, item.data() as ActivityLogDocument)));
  });
}

export async function listActivityLog(db: Firestore, gameId: string): Promise<ActivityLogEntry[]> {
  const source = query(activityLogCollection(db, gameId), orderBy("atMs", "desc"));
  const snapshot = await getDocs(source);
  return snapshot.docs.map((item) => fromActivityLogDocument(item.id, item.data() as ActivityLogDocument));
}

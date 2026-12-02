import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { getAuth, type Auth } from "firebase/auth";
import { getFirestore, type Firestore } from "firebase/firestore";
import { readFirebaseConfig } from "./readFirebaseConfig";

export type FirebaseClients = {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
};

export type FirebaseInitResult = { ok: true; clients: FirebaseClients } | { ok: false; error: Error };

function getOrInitializeApp(config: ReturnType<typeof readFirebaseConfig>): FirebaseApp {
  return getApps().length > 0 ? getApp() : initializeApp(config);
}

function readFirestoreDatabaseId(env: Record<string, string | undefined>): string {
  const value = env.VITE_FIREBASE_FIRESTORE_DATABASE_ID?.trim();
  if (!value) {
    throw new Error("Missing required Firebase env var: VITE_FIREBASE_FIRESTORE_DATABASE_ID");
  }
  return value;
}

export function initFirebase(env: Record<string, string | undefined> = import.meta.env): FirebaseInitResult {
  try {
    const config = readFirebaseConfig(env);
    const databaseId = readFirestoreDatabaseId(env);
    const app = getOrInitializeApp(config);
    return {
      ok: true,
      clients: {
        app,
        auth: getAuth(app),
        db: getFirestore(app, databaseId),
      },
    };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error : new Error(String(error)),
    };
  }
}

export const firebaseInit = initFirebase();

import { deleteApp, initializeApp, type FirebaseApp } from "firebase/app";
import {
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  getAuth,
  signInAnonymously,
  type Auth,
} from "firebase/auth";
import {
  connectFirestoreEmulator,
  deleteDoc,
  doc,
  getDoc,
  getFirestore,
  setDoc,
  type Firestore,
} from "firebase/firestore";
import { deleteApp as deleteAdminApp, initializeApp as initializeAdminApp } from "firebase-admin/app";
import { getAuth as getAdminAuth } from "firebase-admin/auth";
import { getFirestore as getAdminFirestore, type Firestore as AdminFirestore } from "firebase-admin/firestore";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { MissionBankEntry, Prize } from "../../src/domain/game/types";
import { createPlayerAccusation } from "../../src/firebase/accusations/repository";
import {
  archiveHostGame,
  cancelHostGame,
  configureHostPrizes,
  createHostGame,
  deleteHostHistoryGame,
  endHostInProgress,
  findGameForHost,
  listHostHistoryGames,
  openHostLobby,
  showHostResults,
  assignHostMissions,
  startHostInProgress,
} from "../../src/firebase/games/repository";
import { joinOrClaimPlayer, lookupGameByCode, subscribeJoinableGame } from "../../src/firebase/players/repository";
import { approveHostSubmission, createPlayerSubmission } from "../../src/firebase/submissions/repository";

const PROJECT_ID = process.env.GCLOUD_PROJECT ?? "demo-christmas-secret-mission";
const DATABASE_ID = "xmas-secret-mission";
const AUTH_HOST = "http://127.0.0.1:9099";
const FIRESTORE_HOST = "127.0.0.1";
const FIRESTORE_PORT = 8080;

const PRIZES: Prize[] = [
  { rank: 1, name: "Winterberry Mug" },
  { rank: 2, name: "Evergreen Candle" },
  { rank: 3, name: "Hot Cocoa Tin" },
];

const MISSION_BANK: MissionBankEntry[] = [
  { id: "m-easy-1", difficulty: "Easy", points: 10, descriptionEn: "Easy 1", descriptionZh: "簡單 1" },
  { id: "m-med-1", difficulty: "Medium", points: 20, descriptionEn: "Medium 1", descriptionZh: "中等 1" },
  { id: "m-hard-1", difficulty: "Hard", points: 30, descriptionEn: "Hard 1", descriptionZh: "困難 1" },
  { id: "m-easy-2", difficulty: "Easy", points: 10, descriptionEn: "Easy 2", descriptionZh: "簡單 2" },
  { id: "m-med-2", difficulty: "Medium", points: 20, descriptionEn: "Medium 2", descriptionZh: "中等 2" },
  { id: "m-hard-2", difficulty: "Hard", points: 30, descriptionEn: "Hard 2", descriptionZh: "困難 2" },
];

type ClientBundle = {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
};

function createEmulatorClient(name: string): ClientBundle {
  const app = initializeApp(
    {
      apiKey: "demo-api-key",
      authDomain: `${PROJECT_ID}.firebaseapp.com`,
      projectId: PROJECT_ID,
    },
    name
  );
  const auth = getAuth(app);
  connectAuthEmulator(auth, AUTH_HOST, { disableWarnings: true });
  const db = getFirestore(app, DATABASE_ID);
  connectFirestoreEmulator(db, FIRESTORE_HOST, FIRESTORE_PORT);
  return { app, auth, db };
}

async function assertGameCompletelyRemoved(
  adminDb: AdminFirestore,
  gameId: string,
  gameCode: string,
  playerIds: string[]
) {
  expect((await adminDb.doc(`games/${gameId}`).get()).exists).toBe(false);
  expect((await adminDb.doc(`gameCodes/${gameCode}`).get()).exists).toBe(false);

  const subcollections = ["players", "uidLocks", "catalog", "submissions", "accusations", "activityLog"];
  for (const sub of subcollections) {
    const snap = await adminDb.collection(`games/${gameId}/${sub}`).get();
    expect(snap.size, `Expected games/${gameId}/${sub} to be empty`).toBe(0);
  }

  for (const playerId of playerIds) {
    const itemsSnap = await adminDb.collection(`games/${gameId}/playerMissions/${playerId}/items`).get();
    expect(itemsSnap.size, `Expected playerMissions/${playerId}/items to be empty`).toBe(0);
  }
}

describe("Firestore rules & repositories: Permanent history Game deletion", () => {
  const clients: ClientBundle[] = [];
  let adminApp: ReturnType<typeof initializeAdminApp>;
  let adminDb: AdminFirestore;
  let hostA: ClientBundle;
  let hostB: ClientBundle;
  let player1: ClientBundle;
  let player2: ClientBundle;
  let hostAUid = "";
  let hostBUid = "";
  let player1Uid = "";
  let player2Uid = "";

  const runSuffix = `${Date.now()}-${Math.floor(Math.random() * 100_000)}`;
  const missionBankDocId = `bank-preserve-${runSuffix}`;

  beforeAll(async () => {
    adminApp = initializeAdminApp({ projectId: PROJECT_ID }, `delete-admin-${runSuffix}`);
    adminDb = getAdminFirestore(adminApp, DATABASE_ID);

    // Seed a global Mission Bank entry to prove deletion never touches it.
    await adminDb.doc(`missionBank/${missionBankDocId}`).set({
      difficulty: "Easy",
      points: 10,
      descriptionEn: "Preserve me",
      descriptionZh: "保留此任務",
    });

    hostA = createEmulatorClient(`delete-host-a-${runSuffix}`);
    hostB = createEmulatorClient(`delete-host-b-${runSuffix}`);
    player1 = createEmulatorClient(`delete-player-1-${runSuffix}`);
    player2 = createEmulatorClient(`delete-player-2-${runSuffix}`);
    clients.push(hostA, hostB, player1, player2);

    const credA = await createUserWithEmailAndPassword(
      hostA.auth,
      `delete-host-a-${runSuffix}@example.com`,
      "password123"
    );
    hostAUid = credA.user.uid;

    const credB = await createUserWithEmailAndPassword(
      hostB.auth,
      `delete-host-b-${runSuffix}@example.com`,
      "password123"
    );
    hostBUid = credB.user.uid;

    const credP1 = await signInAnonymously(player1.auth);
    player1Uid = credP1.user.uid;

    const credP2 = await signInAnonymously(player2.auth);
    player2Uid = credP2.user.uid;
  });

  afterAll(async () => {
    await Promise.all(clients.map((client) => deleteApp(client.app)));
    await deleteAdminApp(adminApp);
  });

  async function createFullArchivedGameForHostA() {
    const setup = await createHostGame(hostA.db, { hostUid: hostAUid });
    const configured = await configureHostPrizes(hostA.db, setup, PRIZES);
    const lobby = await openHostLobby(hostA.db, configured);
    const p1 = await joinOrClaimPlayer(player1.db, lobby, {
      uid: player1Uid,
      nickname: "Alice",
      avatarId: "santa",
    });
    const p2 = await joinOrClaimPlayer(player2.db, lobby, {
      uid: player2Uid,
      nickname: "Bob",
      avatarId: "elf",
    });
    const assigned = await assignHostMissions(hostA.db, lobby, { missionBank: MISSION_BANK });
    const started = { game: await startHostInProgress(hostA.db, assigned.game), missions: assigned.missions };
    const p1Mission = started.missions.find((m) => m.holderPlayerId === p1.id)!;
    const p2Mission = started.missions.find((m) => m.holderPlayerId === p2.id)!;

    // Create Submission + Host approval + Accusation so every subcollection has documents.
    const submission = await createPlayerSubmission(player1.db, started.game, {
      player: p1,
      mission: p1Mission,
    });
    await approveHostSubmission(hostA.db, started.game, submission.id);
    await createPlayerAccusation(player1.db, started.game, {
      accuser: p1,
      accused: p2,
      catalogMission: {
        id: p2Mission.id,
        bankId: p2Mission.bankId,
        difficulty: p2Mission.difficulty,
        points: p2Mission.points,
        descriptionEn: p2Mission.descriptionEn,
        descriptionZh: p2Mission.descriptionZh,
        closed: false,
      },
    });

    const revealed = await endHostInProgress(hostA.db, started.game, { bulkDismissPending: true });
    const results = await showHostResults(hostA.db, revealed.game);
    const archived = await archiveHostGame(hostA.db, results, { nowMs: 1_700_050_000_000 });
    return { game: archived, players: [p1, p2], missions: started.missions };
  }

  it("completely deletes an Archived Game and all nested records while enforcing ownership and preserving unrelated data", async () => {
    const { game: archived, players } = await createFullArchivedGameForHostA();

    // Create a Cancelled Game for Host A as well.
    const setupCancelled = await createHostGame(hostA.db, { hostUid: hostAUid });
    const configuredCancelled = await configureHostPrizes(hostA.db, setupCancelled, PRIZES);
    const lobbyCancelled = await openHostLobby(hostA.db, configuredCancelled);
    const cancelledPlayer = await joinOrClaimPlayer(player1.db, lobbyCancelled, {
      uid: player1Uid,
      nickname: "Alice",
      avatarId: "santa",
    });
    const cancelled = await cancelHostGame(hostA.db, lobbyCancelled, { nowMs: 1_700_060_000_000 });

    // Create Host A's current unfinished Game and Host B's unrelated Game.
    const currentUnfinished = await createHostGame(hostA.db, { hostUid: hostAUid });
    const hostBGame = await createHostGame(hostB.db, { hostUid: hostBUid });

    // Other Host and Player cannot delete Host A's Archived Game or its subcollections / gameCode.
    await expect(deleteDoc(doc(hostB.db, "games", archived.id))).rejects.toThrow();
    await expect(deleteDoc(doc(hostB.db, "gameCodes", archived.gameCode))).rejects.toThrow();
    await expect(deleteDoc(doc(hostB.db, "games", archived.id, "players", players[0].id))).rejects.toThrow();
    await expect(deleteDoc(doc(player1.db, "games", archived.id))).rejects.toThrow();
    await expect(deleteDoc(doc(player1.db, "gameCodes", archived.gameCode))).rejects.toThrow();
    await expect(deleteDoc(doc(player1.db, "games", archived.id, "players", players[0].id))).rejects.toThrow();

    // Owning Host cannot delete an unfinished Game directly through rules or repository.
    await expect(deleteHostHistoryGame(hostA.db, hostAUid, currentUnfinished.id)).rejects.toThrow();
    await expect(deleteDoc(doc(hostA.db, "games", currentUnfinished.id))).rejects.toThrow();
    await expect(deleteDoc(doc(hostA.db, "gameCodes", currentUnfinished.gameCode))).rejects.toThrow();

    // Concurrent writes cannot recreate records in an Archived Game.
    await expect(
      setDoc(doc(player1.db, "games", archived.id, "players", "eve"), {
        uid: player1Uid,
        nickname: "Eve",
        avatarId: "santa",
        score: 0,
      })
    ).rejects.toThrow();
    await expect(
      setDoc(doc(hostA.db, "games", archived.id, "activityLog", "late-entry"), {
        atMs: Date.now(),
        kind: "gameArchived",
      })
    ).rejects.toThrow();
    await expect(
      setDoc(doc(hostA.db, "gameCodes", "RECR99"), {
        gameId: archived.id,
        hostUid: hostAUid,
      })
    ).rejects.toThrow();

    // Open a real Player onSnapshot subscription before deletion to prove live Firestore emits null cleanly.
    const observedPhases: Array<string | null> = [];
    let resolveInitial!: () => void;
    let resolveDeleted!: () => void;
    const initialReceived = new Promise<void>((resolve) => {
      resolveInitial = resolve;
    });
    const deletedReceived = new Promise<void>((resolve) => {
      resolveDeleted = resolve;
    });
    const unsubscribePlayer = subscribeJoinableGame(player1.db, archived.id, (next) => {
      observedPhases.push(next ? next.phase : null);
      if (next?.phase === "Archived") {
        resolveInitial();
      }
      if (next === null) {
        resolveDeleted();
      }
    });
    await initialReceived;

    // Delete the Archived Game via repository.
    await deleteHostHistoryGame(hostA.db, hostAUid, archived.id);
    await deletedReceived;
    unsubscribePlayer();
    expect(observedPhases[0]).toBe("Archived");
    expect(observedPhases[observedPhases.length - 1]).toBeNull();

    await assertGameCompletelyRemoved(
      adminDb,
      archived.id,
      archived.gameCode,
      players.map((p) => p.id)
    );
    expect(await lookupGameByCode(player1.db, archived.gameCode)).toBeNull();

    // Delete the Cancelled Game via repository.
    await deleteHostHistoryGame(hostA.db, hostAUid, cancelled.id);
    await assertGameCompletelyRemoved(adminDb, cancelled.id, cancelled.gameCode, [cancelledPlayer.id]);
    expect(await lookupGameByCode(player1.db, cancelled.gameCode)).toBeNull();

    // Host A's history is now empty, while current Game, coordination record, Mission Bank, Auth, and Host B's Game survive.
    expect(await listHostHistoryGames(hostA.db, hostAUid)).toEqual([]);
    expect((await findGameForHost(hostA.db, hostAUid))?.id).toBe(currentUnfinished.id);
    expect((await getDoc(doc(hostA.db, "hostCurrentGames", hostAUid))).data()).toEqual({
      gameId: currentUnfinished.id,
    });
    expect((await adminDb.doc(`missionBank/${missionBankDocId}`).get()).exists).toBe(true);
    expect((await adminDb.doc(`games/${hostBGame.id}`).get()).exists).toBe(true);
    expect((await adminDb.doc(`gameCodes/${hostBGame.gameCode}`).get()).exists).toBe(true);

    const adminAuth = getAdminAuth(adminApp);
    expect((await adminAuth.getUser(hostAUid)).uid).toBe(hostAUid);
    expect((await adminAuth.getUser(player1Uid)).uid).toBe(player1Uid);

    // Clean up Host A's current unfinished Game so the next test can create another Game for Host A.
    await cancelHostGame(hostA.db, currentUnfinished);
  });

  it("recovers safely from interrupted partial cleanup across every phase boundary without losing authorization", async () => {
    const { game: archived, players } = await createFullArchivedGameForHostA();

    // Fail before subcollections (after playerMissions were deleted).
    await expect(
      deleteHostHistoryGame(hostA.db, hostAUid, archived.id, {
        onBeforeStep: (step) => {
          if (step === "subcollections") {
            throw new Error("Simulated crash before subcollections");
          }
        },
      })
    ).rejects.toThrow("Simulated crash before subcollections");

    // Root Game must still exist and stay listed in History so retry is authorized and visible.
    expect((await adminDb.doc(`games/${archived.id}`).get()).exists).toBe(true);
    expect((await listHostHistoryGames(hostA.db, hostAUid)).some((g) => g.id === archived.id)).toBe(true);

    // Fail before gameCode (after subcollections were deleted).
    await expect(
      deleteHostHistoryGame(hostA.db, hostAUid, archived.id, {
        onBeforeStep: (step) => {
          if (step === "gameCode") {
            throw new Error("Simulated crash before gameCode");
          }
        },
      })
    ).rejects.toThrow("Simulated crash before gameCode");

    expect((await adminDb.doc(`games/${archived.id}`).get()).exists).toBe(true);
    expect((await adminDb.doc(`gameCodes/${archived.gameCode}`).get()).exists).toBe(true);

    // Fail before root Game deletion (after gameCode was deleted).
    await expect(
      deleteHostHistoryGame(hostA.db, hostAUid, archived.id, {
        onBeforeStep: (step) => {
          if (step === "game") {
            throw new Error("Simulated crash before root game");
          }
        },
      })
    ).rejects.toThrow("Simulated crash before root game");

    expect((await adminDb.doc(`games/${archived.id}`).get()).exists).toBe(true);
    expect((await adminDb.doc(`gameCodes/${archived.gameCode}`).get()).exists).toBe(false);

    // Final retry finishes cleanly with zero remaining documents.
    await deleteHostHistoryGame(hostA.db, hostAUid, archived.id);
    await assertGameCompletelyRemoved(
      adminDb,
      archived.id,
      archived.gameCode,
      players.map((p) => p.id)
    );
    expect((await listHostHistoryGames(hostA.db, hostAUid)).some((g) => g.id === archived.id)).toBe(false);
  });
});

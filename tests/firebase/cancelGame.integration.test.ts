import { deleteApp, initializeApp, type FirebaseApp } from "firebase/app";
import {
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  getAuth,
  signInAnonymously,
  type Auth,
} from "firebase/auth";
import {
  collection,
  connectFirestoreEmulator,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  setDoc,
  updateDoc,
  type Firestore,
} from "firebase/firestore";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { MissionBankEntry, Prize } from "../../src/domain/game/types";
import {
  archiveHostGame,
  cancelHostGame,
  configureHostPrizes,
  createHostGame,
  endHostInProgress,
  findGameForHost,
  openHostLobby,
  showHostResults,
  assignHostMissions,
  startHostInProgress,
} from "../../src/firebase/games/repository";
import { getOpenGame, joinOrClaimPlayer, kickPlayer, reissuePlayerAccess } from "../../src/firebase/players/repository";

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

describe("Firestore rules & repositories: Cancel Game before play begins", () => {
  const clients: ClientBundle[] = [];
  let hostA: ClientBundle;
  let hostB: ClientBundle;
  let player1: ClientBundle;
  let player2: ClientBundle;
  let hostAUid = "";
  let player1Uid = "";
  let player2Uid = "";

  const runSuffix = `${Date.now()}-${Math.floor(Math.random() * 100_000)}`;

  beforeAll(async () => {
    hostA = createEmulatorClient(`cancel-host-a-${runSuffix}`);
    hostB = createEmulatorClient(`cancel-host-b-${runSuffix}`);
    player1 = createEmulatorClient(`cancel-player-1-${runSuffix}`);
    player2 = createEmulatorClient(`cancel-player-2-${runSuffix}`);
    clients.push(hostA, hostB, player1, player2);

    const credA = await createUserWithEmailAndPassword(
      hostA.auth,
      `cancel-host-a-${runSuffix}@example.com`,
      "password123"
    );
    hostAUid = credA.user.uid;
    await createUserWithEmailAndPassword(hostB.auth, `cancel-host-b-${runSuffix}@example.com`, "password123");

    const credP1 = await signInAnonymously(player1.auth);
    player1Uid = credP1.user.uid;
    const credP2 = await signInAnonymously(player2.auth);
    player2Uid = credP2.user.uid;
  });

  afterAll(async () => {
    await Promise.all(clients.map((client) => deleteApp(client.app)));
  });

  it("cancels a Setup Game atomically, logs closure, retains records, and releases the slot for a next Game", async () => {
    const setupGame = await createHostGame(hostA.db, { hostUid: hostAUid });
    expect(setupGame.phase).toBe("Setup");

    // Unauthorized Host and anonymous Player cannot cancel Host A's Setup Game.
    await expect(
      updateDoc(doc(hostB.db, "games", setupGame.id), { phase: "Cancelled", closedAtMs: 1_700_001_000_000 })
    ).rejects.toThrow();
    await expect(
      updateDoc(doc(player1.db, "games", setupGame.id), { phase: "Cancelled", closedAtMs: 1_700_001_000_000 })
    ).rejects.toThrow();

    // Host A cannot cancel without atomically deleting hostCurrentGames.
    await expect(
      updateDoc(doc(hostA.db, "games", setupGame.id), { phase: "Cancelled", closedAtMs: 1_700_001_000_000 })
    ).rejects.toThrow();

    const cancelled = await cancelHostGame(hostA.db, setupGame, { nowMs: 1_700_001_000_000 });
    expect(cancelled.phase).toBe("Cancelled");
    expect(cancelled.closedAtMs).toBe(1_700_001_000_000);

    const slotSnap = await getDoc(doc(hostA.db, "hostCurrentGames", hostAUid));
    expect(slotSnap.exists()).toBe(false);

    const retainedSnap = await getDoc(doc(hostA.db, "games", setupGame.id));
    expect(retainedSnap.exists()).toBe(true);
    expect(retainedSnap.data()?.phase).toBe("Cancelled");

    const logSnap = await getDocs(collection(hostA.db, "games", setupGame.id, "activityLog"));
    expect(logSnap.docs.some((entry) => entry.data().kind === "gameCancelled")).toBe(true);

    // No unfinished Game remains.
    expect(await findGameForHost(hostA.db, hostAUid)).toBeNull();
  });

  it("cancels a Lobby Game, notifies existing Players read-only, blocks all further writes, and unlocks create-next", async () => {
    const setupGame = await createHostGame(hostA.db, { hostUid: hostAUid });
    const configured = await configureHostPrizes(hostA.db, setupGame, PRIZES);
    const lobby = await openHostLobby(hostA.db, configured);

    const seat1 = await joinOrClaimPlayer(player1.db, lobby, {
      uid: player1Uid,
      nickname: "Alice",
      avatarId: "santa",
    });
    expect(seat1.id).toBe("alice");

    const seat2 = await joinOrClaimPlayer(player2.db, lobby, {
      uid: player2Uid,
      nickname: "Bob",
      avatarId: "elf",
    });
    expect(seat2.id).toBe("bob");
    await reissuePlayerAccess(hostA.db, lobby, "bob");

    // Non-owning Host and waiting Player cannot cancel.
    await expect(
      updateDoc(doc(hostB.db, "games", lobby.id), { phase: "Cancelled", closedAtMs: 1_700_002_000_000 })
    ).rejects.toThrow();
    await expect(
      updateDoc(doc(player1.db, "games", lobby.id), { phase: "Cancelled", closedAtMs: 1_700_002_000_000 })
    ).rejects.toThrow();

    const cancelled = await cancelHostGame(hostA.db, lobby, { nowMs: 1_700_002_000_000 });
    expect(cancelled.phase).toBe("Cancelled");
    expect(cancelled.closedAtMs).toBe(1_700_002_000_000);

    // Existing Player can read the Cancelled Game and retained roster, but not Activity Log.
    const readableGame = await getOpenGame(player1.db, cancelled.id);
    expect(readableGame?.phase).toBe("Cancelled");
    const playersSnap = await getDocs(collection(player1.db, "games", cancelled.id, "players"));
    expect(playersSnap.docs.map((item) => item.id)).toContain("alice");
    await expect(getDocs(collection(player1.db, "games", cancelled.id, "activityLog"))).rejects.toThrow();
    await expect(getDocs(collection(hostB.db, "games", cancelled.id, "activityLog"))).rejects.toThrow();

    // Cancelled Game rejects new joins, seat reclaims, reopening, Host roster mutations, post-cancel logs, and gameplay writes.
    await expect(
      joinOrClaimPlayer(player2.db, cancelled, { uid: player2Uid, nickname: "Charlie", avatarId: "fox" })
    ).rejects.toThrow();
    await expect(
      joinOrClaimPlayer(player2.db, cancelled, { uid: player2Uid, nickname: "Bob", avatarId: "elf" })
    ).rejects.toThrow();
    await expect(
      setDoc(doc(player2.db, "games", cancelled.id, "players", "charlie"), {
        uid: player2Uid,
        nickname: "Charlie",
        avatarId: "fox",
        score: 0,
      })
    ).rejects.toThrow();
    await expect(updateDoc(doc(hostA.db, "games", cancelled.id), { phase: "Lobby" })).rejects.toThrow();
    await expect(updateDoc(doc(hostA.db, "games", cancelled.id), { phase: "Setup" })).rejects.toThrow();
    await expect(kickPlayer(hostA.db, cancelled, "alice")).rejects.toThrow();
    await expect(reissuePlayerAccess(hostA.db, cancelled, "alice")).rejects.toThrow();
    await expect(
      setDoc(doc(hostA.db, "games", cancelled.id, "activityLog", `post-cancel-${runSuffix}`), {
        atMs: Date.now(),
        kind: "gamePaused",
      })
    ).rejects.toThrow();
    await expect(
      setDoc(doc(player1.db, "games", cancelled.id, "submissions", "alice__m-easy-1"), {
        playerId: "alice",
        missionId: "m-easy-1",
        status: "pending",
        uid: player1Uid,
      })
    ).rejects.toThrow();

    // Host A can immediately create a separate next Game.
    const nextGame = await createHostGame(hostA.db, { hostUid: hostAUid });
    expect(nextGame.id).not.toBe(cancelled.id);
    expect(nextGame.gameCode).not.toBe(cancelled.gameCode);
    expect(nextGame.phase).toBe("Setup");
    expect((await findGameForHost(hostA.db, hostAUid))?.id).toBe(nextGame.id);
  });

  it("rejects cancellation from InProgress, Reveal, Results, and Archived", async () => {
    const setupGame = await findGameForHost(hostA.db, hostAUid);
    expect(setupGame).not.toBeNull();
    const configured = await configureHostPrizes(hostA.db, setupGame!, PRIZES);
    const lobby = await openHostLobby(hostA.db, configured);
    await joinOrClaimPlayer(player1.db, lobby, { uid: player1Uid, nickname: "Alice", avatarId: "santa" });

    const assigned = await assignHostMissions(hostA.db, lobby, { missionBank: MISSION_BANK });

    const started = { game: await startHostInProgress(hostA.db, assigned.game), missions: assigned.missions };
    await expect(cancelHostGame(hostA.db, started.game)).rejects.toThrow(/Setup, Lobby, or Mission Check/);
    await expect(
      updateDoc(doc(hostA.db, "games", started.game.id), { phase: "Cancelled", closedAtMs: Date.now() })
    ).rejects.toThrow();

    const ended = await endHostInProgress(hostA.db, started.game, { bulkDismissPending: true });
    expect(ended.game.phase).toBe("Reveal");
    await expect(cancelHostGame(hostA.db, ended.game)).rejects.toThrow(/Setup, Lobby, or Mission Check/);
    await expect(
      updateDoc(doc(hostA.db, "games", ended.game.id), { phase: "Cancelled", closedAtMs: Date.now() })
    ).rejects.toThrow();

    const resultsGame = await showHostResults(hostA.db, ended.game);
    expect(resultsGame.phase).toBe("Results");
    await expect(cancelHostGame(hostA.db, resultsGame)).rejects.toThrow(/Setup, Lobby, or Mission Check/);
    await expect(
      updateDoc(doc(hostA.db, "games", resultsGame.id), { phase: "Cancelled", closedAtMs: Date.now() })
    ).rejects.toThrow();

    const archived = await archiveHostGame(hostA.db, resultsGame, { nowMs: 1_700_003_600_000 });
    expect(archived.phase).toBe("Archived");
    await expect(cancelHostGame(hostA.db, archived)).rejects.toThrow(/Setup, Lobby, or Mission Check/);
    await expect(
      updateDoc(doc(hostA.db, "games", archived.id), { phase: "Cancelled", closedAtMs: Date.now() })
    ).rejects.toThrow();
  });
});

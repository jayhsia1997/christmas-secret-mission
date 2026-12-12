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
  deleteDoc,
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

describe("Firestore rules & repositories: archive and single-unfinished-Game enforcement", () => {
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
    hostA = createEmulatorClient(`host-a-${runSuffix}`);
    hostB = createEmulatorClient(`host-b-${runSuffix}`);
    player1 = createEmulatorClient(`player-1-${runSuffix}`);
    player2 = createEmulatorClient(`player-2-${runSuffix}`);
    clients.push(hostA, hostB, player1, player2);

    const credA = await createUserWithEmailAndPassword(hostA.auth, `host-a-${runSuffix}@example.com`, "password123");
    hostAUid = credA.user.uid;
    await createUserWithEmailAndPassword(hostB.auth, `host-b-${runSuffix}@example.com`, "password123");

    const credP1 = await signInAnonymously(player1.auth);
    player1Uid = credP1.user.uid;
    const credP2 = await signInAnonymously(player2.auth);
    player2Uid = credP2.user.uid;
  });

  afterAll(async () => {
    await Promise.all(clients.map((client) => deleteApp(client.app)));
  });

  it("enforces at most one unfinished Game per Host even under concurrent creation and direct rule bypasses", async () => {
    const outcomes = await Promise.allSettled([
      createHostGame(hostA.db, { hostUid: hostAUid }),
      createHostGame(hostA.db, { hostUid: hostAUid }),
    ]);

    const fulfilled = outcomes.filter((item) => item.status === "fulfilled");
    const rejected = outcomes.filter((item) => item.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);

    const activeGame = fulfilled[0]!.value;

    // Direct bypass attempt: writing a second Game doc without holding a free slot is rejected by rules.
    await expect(
      setDoc(doc(hostA.db, "games", `bypass-${runSuffix}`), {
        hostUid: hostAUid,
        gameCode: "BYPASS",
        phase: "Setup",
        prizes: [],
        prizeRecipients: null,
        paused: false,
        startedAtMs: null,
        suggestedDurationMinutes: 60,
        accusationSuccessPoints: 5,
        accusationFailurePoints: 10,
        accusationLimit: 3,
        closedAtMs: null,
      })
    ).rejects.toThrow();

    // Direct slot tampering: deleting hostCurrentGames while Game is still unfinished is rejected by rules.
    await expect(deleteDoc(doc(hostA.db, "hostCurrentGames", hostAUid))).rejects.toThrow();

    const found = await findGameForHost(hostA.db, hostAUid);
    expect(found?.id).toBe(activeGame.id);
  });

  it("archives only from Results, enforces authorization and immutability, preserves Player read-only access, and unlocks the next Game", async () => {
    const initial = await findGameForHost(hostA.db, hostAUid);
    expect(initial).not.toBeNull();
    const game1Setup = initial!;

    // Archiving before Results is rejected.
    await expect(archiveHostGame(hostA.db, game1Setup)).rejects.toThrow(/Results/);

    const configured = await configureHostPrizes(hostA.db, game1Setup, PRIZES);
    const lobby = await openHostLobby(hostA.db, configured);

    // Player 1 joins during Lobby; Player 2 joins and has access reissued before archive to test claim rejection.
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

    const assigned = await assignHostMissions(hostA.db, lobby, { missionBank: MISSION_BANK });

    const started = { game: await startHostInProgress(hostA.db, assigned.game), missions: assigned.missions };
    const ended = await endHostInProgress(hostA.db, started.game, { bulkDismissPending: true });
    const resultsGame = await showHostResults(hostA.db, ended.game);
    expect(resultsGame.phase).toBe("Results");

    // Other Host and Player cannot archive Host A's Game.
    await expect(
      updateDoc(doc(hostB.db, "games", resultsGame.id), { phase: "Archived", closedAtMs: 1_700_003_600_000 })
    ).rejects.toThrow();
    await expect(
      updateDoc(doc(player1.db, "games", resultsGame.id), { phase: "Archived", closedAtMs: 1_700_003_600_000 })
    ).rejects.toThrow();

    // Host A cannot archive without releasing hostCurrentGames atomically.
    await expect(
      updateDoc(doc(hostA.db, "games", resultsGame.id), { phase: "Archived", closedAtMs: 1_700_003_600_000 })
    ).rejects.toThrow();

    // Atomic archive succeeds, records closure metadata + Host-only Activity Log, and releases the slot.
    const archived = await archiveHostGame(hostA.db, resultsGame, { nowMs: 1_700_003_600_000 });
    expect(archived.phase).toBe("Archived");
    expect(archived.closedAtMs).toBe(1_700_003_600_000);

    const slotAfterArchive = await getDoc(doc(hostA.db, "hostCurrentGames", hostAUid));
    expect(slotAfterArchive.exists()).toBe(false);

    const hostLogSnap = await getDocs(collection(hostA.db, "games", archived.id, "activityLog"));
    expect(hostLogSnap.docs.some((entry) => entry.data().kind === "gameArchived")).toBe(true);

    // Activity Log remains Host-only.
    await expect(getDocs(collection(player1.db, "games", archived.id, "activityLog"))).rejects.toThrow();
    await expect(getDocs(collection(hostB.db, "games", archived.id, "activityLog"))).rejects.toThrow();

    // Existing Player 1 retains read-only access to archived Game, players, catalog, and revealed missions.
    const readableGame = await getOpenGame(player1.db, archived.id);
    expect(readableGame?.phase).toBe("Archived");
    const playersSnap = await getDocs(collection(player1.db, "games", archived.id, "players"));
    expect(playersSnap.docs.map((item) => item.id)).toContain("alice");
    const catalogSnap = await getDocs(collection(player1.db, "games", archived.id, "catalog"));
    expect(catalogSnap.size).toBe(6);
    const missionsSnap = await getDocs(
      collection(player1.db, "games", archived.id, "playerMissions", "alice", "items")
    );
    expect(missionsSnap.size).toBe(3);

    // Archived Game rejects new joins, access reclamation (claiming an open seat), reopening, Host roster mutations, and gameplay writes.
    await expect(
      joinOrClaimPlayer(player2.db, archived, {
        uid: player2Uid,
        nickname: "Charlie",
        avatarId: "fox",
      })
    ).rejects.toThrow();
    await expect(
      joinOrClaimPlayer(player2.db, archived, {
        uid: player2Uid,
        nickname: "Bob",
        avatarId: "elf",
      })
    ).rejects.toThrow();
    await expect(
      updateDoc(doc(player2.db, "games", archived.id, "players", "bob"), { uid: player2Uid })
    ).rejects.toThrow();
    await expect(
      setDoc(doc(player2.db, "games", archived.id, "players", "charlie"), {
        uid: player2Uid,
        nickname: "Charlie",
        avatarId: "fox",
        score: 0,
      })
    ).rejects.toThrow();
    await expect(
      setDoc(doc(player2.db, "games", archived.id, "uidLocks", player2Uid), { playerId: "bob" })
    ).rejects.toThrow();
    await expect(updateDoc(doc(hostA.db, "games", archived.id), { phase: "Results" })).rejects.toThrow();
    await expect(reissuePlayerAccess(hostA.db, archived, "alice")).rejects.toThrow();
    await expect(kickPlayer(hostA.db, archived, "alice")).rejects.toThrow();
    await expect(
      setDoc(doc(hostA.db, "games", archived.id, "activityLog", `post-archive-${runSuffix}`), {
        atMs: Date.now(),
        kind: "gamePaused",
      })
    ).rejects.toThrow();
    await expect(
      setDoc(doc(player1.db, "games", archived.id, "submissions", "alice__m-easy-1"), {
        playerId: "alice",
        missionId: "m-easy-1",
        status: "pending",
        uid: player1Uid,
      })
    ).rejects.toThrow();

    // With no unfinished Game, findGameForHost returns null and Host A can create an isolated next Game.
    expect(await findGameForHost(hostA.db, hostAUid)).toBeNull();

    const nextGame = await createHostGame(hostA.db, { hostUid: hostAUid });
    expect(nextGame.id).not.toBe(archived.id);
    expect(nextGame.gameCode).not.toBe(archived.gameCode);
    expect(nextGame.phase).toBe("Setup");
    expect(nextGame.closedAtMs).toBeNull();

    const nextPlayersSnap = await getDocs(collection(hostA.db, "games", nextGame.id, "players"));
    expect(nextPlayersSnap.size).toBe(0);

    // Reload / sign-in selects the new unfinished Game rather than the archived one.
    const selected = await findGameForHost(hostA.db, hostAUid);
    expect(selected?.id).toBe(nextGame.id);
  });
});

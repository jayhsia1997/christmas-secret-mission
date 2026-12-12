import { deleteApp, initializeApp, type FirebaseApp } from "firebase/app";
import {
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  getAuth,
  signInAnonymously,
  type Auth,
} from "firebase/auth";
import { collection, connectFirestoreEmulator, getDocs, getFirestore, type Firestore } from "firebase/firestore";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { MissionBankEntry, Prize } from "../../src/domain/game/types";
import {
  archiveHostGame,
  cancelHostGame,
  configureHostPrizes,
  createHostGame,
  endHostInProgress,
  findGameForHost,
  getHostHistoryGameDetail,
  listHostHistoryGames,
  openHostLobby,
  showHostResults,
  assignHostMissions,
  startHostInProgress,
} from "../../src/firebase/games/repository";
import { joinOrClaimPlayer } from "../../src/firebase/players/repository";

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

describe("Firestore rules & repositories: Owner-scoped Game History", () => {
  const clients: ClientBundle[] = [];
  let hostA: ClientBundle;
  let hostB: ClientBundle;
  let player1: ClientBundle;
  let hostAUid = "";
  let hostBUid = "";
  let player1Uid = "";

  const runSuffix = `${Date.now()}-${Math.floor(Math.random() * 100_000)}`;

  beforeAll(async () => {
    hostA = createEmulatorClient(`history-host-a-${runSuffix}`);
    hostB = createEmulatorClient(`history-host-b-${runSuffix}`);
    player1 = createEmulatorClient(`history-player-1-${runSuffix}`);
    clients.push(hostA, hostB, player1);

    const credA = await createUserWithEmailAndPassword(
      hostA.auth,
      `history-host-a-${runSuffix}@example.com`,
      "password123"
    );
    hostAUid = credA.user.uid;

    const credB = await createUserWithEmailAndPassword(
      hostB.auth,
      `history-host-b-${runSuffix}@example.com`,
      "password123"
    );
    hostBUid = credB.user.uid;

    const credP1 = await signInAnonymously(player1.auth);
    player1Uid = credP1.user.uid;
  });

  afterAll(async () => {
    await Promise.all(clients.map((client) => deleteApp(client.app)));
  });

  it("lists only the signed-in Host's Archived and Cancelled Games in stable order and blocks other Hosts and Players", async () => {
    // Host A creates, plays, and archives Game 1 (older closure).
    const setupA1 = await createHostGame(hostA.db, { hostUid: hostAUid });
    const configuredA1 = await configureHostPrizes(hostA.db, setupA1, PRIZES);
    const lobbyA1 = await openHostLobby(hostA.db, configuredA1);
    await joinOrClaimPlayer(player1.db, lobbyA1, {
      uid: player1Uid,
      nickname: "Alice",
      avatarId: "santa",
    });
    const assigned = await assignHostMissions(hostA.db, lobbyA1, { missionBank: MISSION_BANK });
    const startedA1 = { game: await startHostInProgress(hostA.db, assigned.game), missions: assigned.missions };
    const revealedA1 = await endHostInProgress(hostA.db, startedA1.game, { bulkDismissPending: true });
    const resultsA1 = await showHostResults(hostA.db, revealedA1.game);
    const archivedA1 = await archiveHostGame(hostA.db, resultsA1, { nowMs: 1_700_010_000_000 });

    // Host A creates and cancels Game 2 (newer closure).
    const setupA2 = await createHostGame(hostA.db, { hostUid: hostAUid });
    const configuredA2 = await configureHostPrizes(hostA.db, setupA2, PRIZES);
    const lobbyA2 = await openHostLobby(hostA.db, configuredA2);
    await joinOrClaimPlayer(player1.db, lobbyA2, {
      uid: player1Uid,
      nickname: "Alice",
      avatarId: "santa",
    });
    const cancelledA2 = await cancelHostGame(hostA.db, lobbyA2, { nowMs: 1_700_020_000_000 });

    // Host A creates an unfinished Game 3 (must not appear in history).
    const unfinishedA3 = await createHostGame(hostA.db, { hostUid: hostAUid });

    // Host B creates and cancels their own Game B1.
    const setupB1 = await createHostGame(hostB.db, { hostUid: hostBUid });
    const cancelledB1 = await cancelHostGame(hostB.db, setupB1, { nowMs: 1_700_030_000_000 });

    // Host A sees only their closed Games, ordered newest closed first.
    const hostAHistory = await listHostHistoryGames(hostA.db, hostAUid);
    expect(hostAHistory.map((game) => game.id)).toEqual([cancelledA2.id, archivedA1.id]);
    expect(hostAHistory.map((game) => game.phase)).toEqual(["Cancelled", "Archived"]);

    // Host A's unfinished Game remains their default current Game.
    expect((await findGameForHost(hostA.db, hostAUid))?.id).toBe(unfinishedA3.id);

    // Host B sees only Host B's closed Game.
    const hostBHistory = await listHostHistoryGames(hostB.db, hostBUid);
    expect(hostBHistory.map((game) => game.id)).toEqual([cancelledB1.id]);

    // Other Hosts and anonymous Players cannot query Host A's history or list /games.
    await expect(listHostHistoryGames(hostB.db, hostAUid)).rejects.toThrow();
    await expect(getDocs(collection(hostB.db, "games"))).rejects.toThrow();
    await expect(listHostHistoryGames(player1.db, hostAUid)).rejects.toThrow();
    await expect(listHostHistoryGames(player1.db, player1Uid)).rejects.toThrow();
    await expect(getDocs(collection(player1.db, "games"))).rejects.toThrow();

    // Host A can read full retained details for Archived and Cancelled Games.
    const archivedDetail = await getHostHistoryGameDetail(hostA.db, hostAUid, archivedA1.id);
    expect(archivedDetail).not.toBeNull();
    expect(archivedDetail?.game.phase).toBe("Archived");
    expect(archivedDetail?.players.map((player) => player.nickname)).toEqual(["Alice"]);
    expect(archivedDetail?.missions).toHaveLength(3);
    expect(archivedDetail?.activityLog.some((entry) => entry.kind === "gameArchived")).toBe(true);

    const cancelledDetail = await getHostHistoryGameDetail(hostA.db, hostAUid, cancelledA2.id);
    expect(cancelledDetail).not.toBeNull();
    expect(cancelledDetail?.game.phase).toBe("Cancelled");
    expect(cancelledDetail?.players.map((player) => player.nickname)).toEqual(["Alice"]);
    expect(cancelledDetail?.missions).toEqual([]);
    expect(cancelledDetail?.activityLog.some((entry) => entry.kind === "gameCancelled")).toBe(true);

    // Unfinished Games are not exposed as history detail.
    expect(await getHostHistoryGameDetail(hostA.db, hostAUid, unfinishedA3.id)).toBeNull();

    // Another Host and an anonymous Player cannot obtain Host-only detail records (Activity Log denied by rules).
    await expect(getHostHistoryGameDetail(hostB.db, hostAUid, archivedA1.id)).rejects.toThrow();
    await expect(getHostHistoryGameDetail(player1.db, hostAUid, archivedA1.id)).rejects.toThrow();
    await expect(getHostHistoryGameDetail(hostB.db, hostAUid, cancelledA2.id)).rejects.toThrow();
    await expect(getHostHistoryGameDetail(player1.db, hostAUid, cancelledA2.id)).rejects.toThrow();
  });
});

import { deleteApp, initializeApp, type FirebaseApp } from "firebase/app";
import {
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  getAuth,
  signInAnonymously,
  type Auth,
} from "firebase/auth";
import { connectFirestoreEmulator, doc, getDoc, getFirestore, type Firestore } from "firebase/firestore";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { MissionBankEntry, Prize } from "../../src/domain/game/types";
import { createPlayerAccusation } from "../../src/firebase/accusations/repository";
import {
  assignHostMissions,
  configureHostPrizes,
  createHostGame,
  openHostLobby,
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

describe("Firestore rules & repositories: Accusation auto-resolution", () => {
  const clients: ClientBundle[] = [];
  let host: ClientBundle;
  let player1: ClientBundle;
  let player2: ClientBundle;
  let hostUid = "";
  let player1Uid = "";
  let player2Uid = "";

  const runSuffix = `${Date.now()}-${Math.floor(Math.random() * 100_000)}`;

  beforeAll(async () => {
    host = createEmulatorClient(`acc-host-${runSuffix}`);
    player1 = createEmulatorClient(`acc-p1-${runSuffix}`);
    player2 = createEmulatorClient(`acc-p2-${runSuffix}`);
    clients.push(host, player1, player2);

    const hostCred = await createUserWithEmailAndPassword(
      host.auth,
      `acc-host-${runSuffix}@example.com`,
      "password123"
    );
    hostUid = hostCred.user.uid;

    const p1Cred = await signInAnonymously(player1.auth);
    player1Uid = p1Cred.user.uid;

    const p2Cred = await signInAnonymously(player2.auth);
    player2Uid = p2Cred.user.uid;
  });

  afterAll(async () => {
    await Promise.all(clients.map((client) => deleteApp(client.app)));
  });

  it("upholds a correct Accusation (awards points, voids Mission, closes Catalog) and dismisses a wrong Accusation (deducts points)", async () => {
    const setup = await createHostGame(host.db, { hostUid });
    const configured = await configureHostPrizes(host.db, setup, PRIZES);
    const lobby = await openHostLobby(host.db, configured);
    const jay = await joinOrClaimPlayer(player1.db, lobby, {
      uid: player1Uid,
      nickname: "Jay",
      avatarId: "santa",
    });
    const esther = await joinOrClaimPlayer(player2.db, lobby, {
      uid: player2Uid,
      nickname: "Esther",
      avatarId: "elf",
    });
    const assigned = await assignHostMissions(host.db, lobby, { missionBank: MISSION_BANK });
    const started = { game: await startHostInProgress(host.db, assigned.game), missions: assigned.missions };
    const estherMission = started.missions.find((m) => m.holderPlayerId === esther.id)!;
    const jayMission = started.missions.find((m) => m.holderPlayerId === jay.id)!;

    // Correct Accusation: Jay catches Esther's actual open Mission.
    const upheld = await createPlayerAccusation(player1.db, started.game, {
      accuser: jay,
      accused: esther,
      catalogMission: {
        id: estherMission.id,
        bankId: estherMission.bankId,
        difficulty: estherMission.difficulty,
        points: estherMission.points,
        descriptionEn: estherMission.descriptionEn,
        descriptionZh: estherMission.descriptionZh,
        closed: false,
      },
    });
    expect(upheld.status).toBe("upheld");

    const jayAfterCatch = await getDoc(doc(host.db, "games", started.game.id, "players", jay.id));
    expect((jayAfterCatch.data() as { score: number }).score).toBe(started.game.accusationSuccessPoints);

    const estherMissionAfter = await getDoc(
      doc(host.db, "games", started.game.id, "playerMissions", esther.id, "items", estherMission.id)
    );
    expect((estherMissionAfter.data() as { voided: boolean }).voided).toBe(true);

    const catalogAfterCatch = await getDoc(doc(host.db, "games", started.game.id, "catalog", estherMission.id));
    expect((catalogAfterCatch.data() as { closed: boolean }).closed).toBe(true);

    // Wrong Accusation: Jay accuses Esther of holding Jay's own Mission.
    const dismissed = await createPlayerAccusation(player1.db, started.game, {
      accuser: { ...jay, score: started.game.accusationSuccessPoints },
      accused: esther,
      catalogMission: {
        id: jayMission.id,
        bankId: jayMission.bankId,
        difficulty: jayMission.difficulty,
        points: jayMission.points,
        descriptionEn: jayMission.descriptionEn,
        descriptionZh: jayMission.descriptionZh,
        closed: false,
      },
    });
    expect(dismissed.status).toBe("dismissed");

    const jayAfterMiss = await getDoc(doc(host.db, "games", started.game.id, "players", jay.id));
    expect((jayAfterMiss.data() as { score: number }).score).toBe(
      started.game.accusationSuccessPoints - started.game.accusationFailurePoints
    );

    const jayMissionAfterMiss = await getDoc(
      doc(host.db, "games", started.game.id, "playerMissions", jay.id, "items", jayMission.id)
    );
    expect((jayMissionAfterMiss.data() as { voided: boolean }).voided).toBe(false);

    const catalogAfterMiss = await getDoc(doc(host.db, "games", started.game.id, "catalog", jayMission.id));
    expect((catalogAfterMiss.data() as { closed: boolean }).closed).toBe(false);
  });
});

import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  setDoc,
  where,
  writeBatch,
  type Firestore,
  type Unsubscribe,
} from "firebase/firestore";
import { applyCommand } from "../../domain/game/applyCommand";
import { createGameCode } from "../../domain/game/gameCode";
import type { Game, GameMission, MissionBankEntry, Player, Prize } from "../../domain/game/types";
import { listMissionBank } from "../missionBank/repository";
import { toCatalogDocument, toPlayerMissionDocument } from "../missions/mapMission";
import { listPlayers } from "../players/repository";
import { fromGameDocument, toGameDocument, type GameDocument } from "./mapGame";

function gameRef(db: Firestore, gameId: string) {
  return doc(db, "games", gameId);
}

function gameCodeRef(db: Firestore, gameCode: string) {
  return doc(db, "gameCodes", gameCode);
}

export async function createHostGame(db: Firestore, input: { hostUid: string; gameId?: string }): Promise<Game> {
  const gameId = input.gameId ?? crypto.randomUUID();
  const gameCode = createGameCode();
  const result = applyCommand(null, {
    type: "CreateGame",
    gameId,
    hostUid: input.hostUid,
    gameCode,
  });

  if (!result.ok) {
    throw new Error(result.reason);
  }

  const batch = writeBatch(db);
  batch.set(gameRef(db, gameId), toGameDocument(result.game));
  batch.set(gameCodeRef(db, gameCode), {
    gameId,
    hostUid: input.hostUid,
  });
  await batch.commit();

  return result.game;
}

async function persistCommandResult(db: Firestore, gameId: string, result: ReturnType<typeof applyCommand>): Promise<Game> {
  if (!result.ok) {
    throw new Error(result.reason);
  }

  await setDoc(gameRef(db, gameId), toGameDocument(result.game), {
    merge: true,
  });
  return result.game;
}

export async function configureHostPrizes(db: Firestore, game: Game, prizes: Prize[]): Promise<Game> {
  return persistCommandResult(
    db,
    game.id,
    applyCommand(game, {
      type: "ConfigurePrizes",
      prizes,
    }),
  );
}

export async function openHostLobby(db: Firestore, game: Game): Promise<Game> {
  return persistCommandResult(db, game.id, applyCommand(game, { type: "OpenLobby" }));
}

export async function startHostGame(
  db: Firestore,
  game: Game,
  input?: {
    players?: Player[];
    missionBank?: MissionBankEntry[];
  },
): Promise<{ game: Game; missions: GameMission[] }> {
  const players = input?.players ?? (await listPlayers(db, game.id));
  const missionBank = input?.missionBank ?? (await listMissionBank(db));
  const result = applyCommand(game, {
    type: "StartGame",
    players,
    missionBank,
  });

  if (!result.ok) {
    throw new Error(result.reason);
  }
  if (!result.missions) {
    throw new Error("StartGame did not produce Missions");
  }

  // Write Catalog + holder Missions while rules still see Lobby on get(), then flip phase.
  const batch = writeBatch(db);
  for (const mission of result.missions) {
    batch.set(doc(db, "games", game.id, "catalog", mission.id), toCatalogDocument(mission));
    batch.set(
      doc(db, "games", game.id, "playerMissions", mission.holderPlayerId, "items", mission.id),
      toPlayerMissionDocument(mission),
    );
  }
  batch.set(gameRef(db, game.id), toGameDocument(result.game), { merge: true });
  await batch.commit();

  return { game: result.game, missions: result.missions };
}

export async function getHostGame(db: Firestore, gameId: string): Promise<Game | null> {
  const snapshot = await getDoc(gameRef(db, gameId));
  if (!snapshot.exists()) {
    return null;
  }

  return fromGameDocument(snapshot.id, snapshot.data() as GameDocument);
}

export async function findGameForHost(db: Firestore, hostUid: string): Promise<Game | null> {
  const snapshot = await getDocs(query(collection(db, "games"), where("hostUid", "==", hostUid), limit(1)));

  const first = snapshot.docs[0];
  if (!first) {
    return null;
  }

  return fromGameDocument(first.id, first.data() as GameDocument);
}

export function subscribeHostGame(db: Firestore, gameId: string, onGame: (game: Game | null) => void): Unsubscribe {
  return onSnapshot(gameRef(db, gameId), (snapshot) => {
    if (!snapshot.exists()) {
      onGame(null);
      return;
    }
    onGame(fromGameDocument(snapshot.id, snapshot.data() as GameDocument));
  });
}

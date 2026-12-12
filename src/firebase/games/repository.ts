import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  setDoc,
  where,
  writeBatch,
  type DocumentReference,
  type Firestore,
  type Unsubscribe,
} from "firebase/firestore";
import { applyCommand } from "../../domain/game/applyCommand";
import { applyHostLiveCommand } from "../../domain/game/applyHostLiveCommand";
import { applyReassignCommand } from "../../domain/game/applyReassignCommand";
import { applyRevealResultsCommand } from "../../domain/game/applyRevealResultsCommand";
import { createGameCode } from "../../domain/game/gameCode";
import { canDeleteHistoryGame, selectHistoryGames } from "../../domain/game/historyGames";
import {
  isClosedPhase,
  isUnfinishedPhase,
  unconfirmedPlayers,
  type Accusation,
  type Game,
  type GameMission,
  type MissionBankEntry,
  type Player,
  type Prize,
  type PrizeRecipient,
  type Submission,
} from "../../domain/game/types";
import type { HistoryGameDetail } from "../../app/services";
import { fromAccusationDocument, type AccusationDocument } from "../accusations/mapAccusation";
import { appendActivityLogAction, listActivityLog } from "../activityLog/repository";
import { listMissionBank } from "../missionBank/repository";
import { toCatalogDocument, toPlayerMissionDocument } from "../missions/mapMission";
import { listAllPlayerMissions } from "../missions/repository";
import { fromPlayerDocument, toPlayerDocument, type PlayerDocument } from "../players/mapPlayer";
import { listPlayers } from "../players/repository";
import { fromSubmissionDocument, type SubmissionDocument } from "../submissions/mapSubmission";
import { fromGameDocument, toGameDocument, type GameDocument } from "./mapGame";

function gameRef(db: Firestore, gameId: string) {
  return doc(db, "games", gameId);
}

function gameCodeRef(db: Firestore, gameCode: string) {
  return doc(db, "gameCodes", gameCode);
}

function hostCurrentGameRef(db: Firestore, hostUid: string) {
  return doc(db, "hostCurrentGames", hostUid);
}

export async function createHostGame(db: Firestore, input: { hostUid: string; gameId?: string }): Promise<Game> {
  const existingUnfinished = await findGameForHost(db, input.hostUid);
  if (existingUnfinished) {
    throw new Error("An unfinished Game already exists");
  }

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

  await runTransaction(db, async (tx) => {
    const slotSnap = await tx.get(hostCurrentGameRef(db, input.hostUid));
    if (slotSnap.exists()) {
      throw new Error("An unfinished Game already exists");
    }
    const codeSnap = await tx.get(gameCodeRef(db, gameCode));
    if (codeSnap.exists()) {
      throw new Error("Game Code collision; please retry");
    }

    tx.set(hostCurrentGameRef(db, input.hostUid), { gameId });
    tx.set(gameRef(db, gameId), toGameDocument(result.game));
    tx.set(gameCodeRef(db, gameCode), {
      gameId,
      hostUid: input.hostUid,
    });
  });

  return result.game;
}

async function persistCommandResult(
  db: Firestore,
  gameId: string,
  result: ReturnType<typeof applyCommand>
): Promise<Game> {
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
    })
  );
}

export async function configureHostAccusationRewards(
  db: Firestore,
  game: Game,
  input: {
    successPoints: number;
    failurePoints: number;
    accusationLimit: number;
  }
): Promise<Game> {
  return persistCommandResult(
    db,
    game.id,
    applyCommand(game, {
      type: "ConfigureAccusationRewards",
      successPoints: input.successPoints,
      failurePoints: input.failurePoints,
      accusationLimit: input.accusationLimit,
    })
  );
}

export async function openHostLobby(db: Firestore, game: Game): Promise<Game> {
  return persistCommandResult(db, game.id, applyCommand(game, { type: "OpenLobby" }));
}

export async function assignHostMissions(
  db: Firestore,
  game: Game,
  input?: {
    players?: Player[];
    missionBank?: MissionBankEntry[];
  }
): Promise<{ game: Game; missions: GameMission[] }> {
  const players = input?.players ?? (await listPlayers(db, game.id));
  const missionBank = input?.missionBank ?? (await listMissionBank(db));
  const result = applyCommand(game, {
    type: "AssignMissions",
    players,
    missionBank,
  });

  if (!result.ok) {
    throw new Error(result.reason);
  }
  if (!result.missions) {
    throw new Error("AssignMissions did not produce Missions");
  }

  // Write Catalog + holder Missions while rules still see Lobby on get(), then flip phase.
  const batch = writeBatch(db);
  for (const mission of result.missions) {
    batch.set(doc(db, "games", game.id, "catalog", mission.id), toCatalogDocument(mission));
    batch.set(
      doc(db, "games", game.id, "playerMissions", mission.holderPlayerId, "items", mission.id),
      toPlayerMissionDocument(mission)
    );
  }
  batch.set(gameRef(db, game.id), toGameDocument(result.game), { merge: true });
  appendActivityLogAction(batch, db, game.id, { type: "AssignMissions" });
  await batch.commit();

  return { game: result.game, missions: result.missions };
}

export async function startHostInProgress(db: Firestore, game: Game): Promise<Game> {
  const players = await listPlayers(db, game.id);
  const result = applyCommand(game, { type: "StartInProgress" });
  if (!result.ok) {
    throw new Error(result.reason);
  }

  const batch = writeBatch(db);
  batch.set(gameRef(db, game.id), toGameDocument(result.game), { merge: true });
  appendActivityLogAction(batch, db, game.id, {
    type: "StartInProgress",
    unconfirmedNicknames: unconfirmedPlayers(players).map((player) => player.nickname),
  });
  await batch.commit();

  return result.game;
}

export async function reassignHostMission(
  db: Firestore,
  game: Game,
  input: { playerId: string; missionId: string }
): Promise<{ players: Player[]; missions: GameMission[] }> {
  const players = await listPlayers(db, game.id);
  const missions = await listAllPlayerMissions(
    db,
    game.id,
    players.map((player) => player.id)
  );
  const missionBank = await listMissionBank(db);
  const result = applyReassignCommand(
    { game, players, missions },
    {
      type: "ReassignMission",
      playerId: input.playerId,
      missionId: input.missionId,
      missionBank,
    }
  );
  if (!result.ok) {
    throw new Error(result.reason);
  }

  const nextPlayer = result.players.find((player) => player.id === input.playerId);
  if (!nextPlayer) {
    throw new Error("Player does not exist");
  }
  const nextMission = result.missions.find((mission) => mission.id === result.missionId);
  if (!nextMission) {
    throw new Error("Replacement Mission missing");
  }

  const batch = writeBatch(db);
  batch.delete(doc(db, "games", game.id, "catalog", result.previousMissionId));
  batch.delete(doc(db, "games", game.id, "playerMissions", input.playerId, "items", result.previousMissionId));
  batch.set(doc(db, "games", game.id, "catalog", nextMission.id), toCatalogDocument(nextMission));
  batch.set(
    doc(db, "games", game.id, "playerMissions", input.playerId, "items", nextMission.id),
    toPlayerMissionDocument(nextMission)
  );
  batch.set(doc(db, "games", game.id, "players", input.playerId), toPlayerDocument(nextPlayer), { merge: true });
  appendActivityLogAction(batch, db, game.id, {
    type: "ReassignMission",
    playerId: nextPlayer.id,
    nickname: nextPlayer.nickname,
    previousMissionId: result.previousMissionId,
    missionId: result.missionId,
  });
  await batch.commit();

  return { players: result.players, missions: result.missions };
}

export async function getHostGame(db: Firestore, gameId: string): Promise<Game | null> {
  const snapshot = await getDoc(gameRef(db, gameId));
  if (!snapshot.exists()) {
    return null;
  }

  return fromGameDocument(snapshot.id, snapshot.data() as GameDocument);
}

export async function findGameForHost(db: Firestore, hostUid: string): Promise<Game | null> {
  const slotSnap = await getDoc(hostCurrentGameRef(db, hostUid));
  if (slotSnap.exists()) {
    const currentGameId = (slotSnap.data() as { gameId?: string }).gameId;
    if (currentGameId) {
      const currentGame = await getHostGame(db, currentGameId);
      if (currentGame && isUnfinishedPhase(currentGame.phase)) {
        return currentGame;
      }
    }
  }

  // Upgrade compatibility: select an existing pre-slot unfinished Game (including Results).
  const snapshot = await getDocs(query(collection(db, "games"), where("hostUid", "==", hostUid)));
  for (const item of snapshot.docs) {
    const candidate = fromGameDocument(item.id, item.data() as GameDocument);
    if (isUnfinishedPhase(candidate.phase)) {
      return candidate;
    }
  }

  return null;
}

export async function listHostHistoryGames(db: Firestore, hostUid: string): Promise<Game[]> {
  const snapshot = await getDocs(query(collection(db, "games"), where("hostUid", "==", hostUid)));
  const owned = snapshot.docs.map((item) => fromGameDocument(item.id, item.data() as GameDocument));
  return selectHistoryGames(owned, hostUid);
}

export async function getHostHistoryGameDetail(
  db: Firestore,
  hostUid: string,
  gameId: string
): Promise<HistoryGameDetail | null> {
  const game = await getHostGame(db, gameId);
  if (!game || game.hostUid !== hostUid || !isClosedPhase(game.phase)) {
    return null;
  }

  const [players, activityLog] = await Promise.all([listPlayers(db, gameId), listActivityLog(db, gameId)]);
  const missions =
    game.phase === "Archived"
      ? await listAllPlayerMissions(
          db,
          gameId,
          players.map((player) => player.id)
        )
      : [];

  return { game, players, missions, activityLog };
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

async function listGameSubmissions(db: Firestore, gameId: string): Promise<Submission[]> {
  const snapshot = await getDocs(collection(db, "games", gameId, "submissions"));
  return snapshot.docs.map((item) => fromSubmissionDocument(item.id, item.data() as SubmissionDocument));
}

async function listGameAccusations(db: Firestore, gameId: string): Promise<Accusation[]> {
  const snapshot = await getDocs(collection(db, "games", gameId, "accusations"));
  return snapshot.docs.map((item) => fromAccusationDocument(item.id, item.data() as AccusationDocument));
}

export async function pauseHostGame(db: Firestore, game: Game): Promise<Game> {
  const result = applyHostLiveCommand({ game, players: [], submissions: [], accusations: [] }, { type: "PauseGame" });
  if (!result.ok) {
    throw new Error(result.reason);
  }
  const batch = writeBatch(db);
  batch.set(gameRef(db, game.id), toGameDocument(result.game), { merge: true });
  appendActivityLogAction(batch, db, game.id, { type: "PauseGame" });
  await batch.commit();
  return result.game;
}

export async function resumeHostGame(db: Firestore, game: Game): Promise<Game> {
  const result = applyHostLiveCommand({ game, players: [], submissions: [], accusations: [] }, { type: "ResumeGame" });
  if (!result.ok) {
    throw new Error(result.reason);
  }
  const batch = writeBatch(db);
  batch.set(gameRef(db, game.id), toGameDocument(result.game), { merge: true });
  appendActivityLogAction(batch, db, game.id, { type: "ResumeGame" });
  await batch.commit();
  return result.game;
}

export async function adjustHostPlayerScore(
  db: Firestore,
  game: Game,
  input: { playerId: string; delta: number }
): Promise<Player[]> {
  return runTransaction(db, async (tx) => {
    const gameSnap = await tx.get(gameRef(db, game.id));
    if (!gameSnap.exists()) {
      throw new Error("Game does not exist");
    }
    const liveGame = fromGameDocument(gameSnap.id, gameSnap.data() as GameDocument);
    const playerSnap = await tx.get(doc(db, "games", game.id, "players", input.playerId));
    if (!playerSnap.exists()) {
      throw new Error("Player does not exist");
    }
    const livePlayer = fromPlayerDocument(playerSnap.id, playerSnap.data() as PlayerDocument);

    const result = applyHostLiveCommand(
      {
        game: liveGame,
        players: [livePlayer],
        submissions: [],
        accusations: [],
      },
      { type: "AdjustScore", playerId: input.playerId, delta: input.delta }
    );
    if (!result.ok) {
      throw new Error(result.reason);
    }

    const updated = result.players.find((player) => player.id === input.playerId);
    if (!updated) {
      throw new Error("Adjusted Player missing");
    }

    tx.update(doc(db, "games", game.id, "players", updated.id), { score: updated.score });
    appendActivityLogAction(tx, db, game.id, {
      type: "AdjustScore",
      playerId: updated.id,
      scoreDelta: input.delta,
    });
    return result.players;
  });
}

export async function endHostInProgress(
  db: Firestore,
  game: Game,
  input: { bulkDismissPending: boolean }
): Promise<{
  game: Game;
  players: Player[];
  submissions: Submission[];
  accusations: Accusation[];
}> {
  const players = await listPlayers(db, game.id);
  const submissions = await listGameSubmissions(db, game.id);
  const accusations = await listGameAccusations(db, game.id);
  const result = applyHostLiveCommand(
    { game, players, submissions, accusations },
    { type: "EndInProgress", bulkDismissPending: input.bulkDismissPending }
  );
  if (!result.ok) {
    throw new Error(result.reason);
  }

  const batch = writeBatch(db);
  batch.set(gameRef(db, game.id), toGameDocument(result.game), { merge: true });

  for (const submission of result.submissions) {
    const prior = submissions.find((item) => item.id === submission.id);
    if (prior && prior.status !== submission.status) {
      batch.update(doc(db, "games", game.id, "submissions", submission.id), {
        status: submission.status,
      });
    }
  }

  for (const accusation of result.accusations) {
    const prior = accusations.find((item) => item.id === accusation.id);
    if (prior && prior.status !== accusation.status) {
      batch.update(doc(db, "games", game.id, "accusations", accusation.id), {
        status: accusation.status,
      });
    }
  }

  appendActivityLogAction(batch, db, game.id, { type: "EndInProgress" });
  await batch.commit();
  return result;
}

export async function showHostResults(db: Firestore, game: Game, recipients?: PrizeRecipient[]): Promise<Game> {
  const players = await listPlayers(db, game.id);
  const result = applyRevealResultsCommand(
    { game, players },
    recipients ? { type: "ShowResults", recipients } : { type: "ShowResults" }
  );
  if (!result.ok) {
    throw new Error(result.reason);
  }
  await setDoc(gameRef(db, game.id), toGameDocument(result.game), { merge: true });
  return result.game;
}

export async function archiveHostGame(db: Firestore, game: Game, input?: { nowMs?: number }): Promise<Game> {
  return runTransaction(db, async (tx) => {
    const gameSnap = await tx.get(gameRef(db, game.id));
    if (!gameSnap.exists()) {
      throw new Error("Game does not exist");
    }
    const liveGame = fromGameDocument(gameSnap.id, gameSnap.data() as GameDocument);
    const slotRef = hostCurrentGameRef(db, liveGame.hostUid);
    const slotSnap = await tx.get(slotRef);

    const result = applyCommand(liveGame, {
      type: "ArchiveGame",
      nowMs: input?.nowMs,
    });
    if (!result.ok) {
      throw new Error(result.reason);
    }

    tx.set(gameRef(db, game.id), toGameDocument(result.game), { merge: true });
    appendActivityLogAction(tx, db, game.id, { type: "ArchiveGame" });

    if (slotSnap.exists() && (slotSnap.data() as { gameId?: string }).gameId === game.id) {
      tx.delete(slotRef);
    }

    return result.game;
  });
}

export async function cancelHostGame(db: Firestore, game: Game, input?: { nowMs?: number }): Promise<Game> {
  return runTransaction(db, async (tx) => {
    const gameSnap = await tx.get(gameRef(db, game.id));
    if (!gameSnap.exists()) {
      throw new Error("Game does not exist");
    }
    const liveGame = fromGameDocument(gameSnap.id, gameSnap.data() as GameDocument);
    const slotRef = hostCurrentGameRef(db, liveGame.hostUid);
    const slotSnap = await tx.get(slotRef);

    const result = applyCommand(liveGame, {
      type: "CancelGame",
      nowMs: input?.nowMs,
    });
    if (!result.ok) {
      throw new Error(result.reason);
    }

    tx.set(gameRef(db, game.id), toGameDocument(result.game), { merge: true });
    appendActivityLogAction(tx, db, game.id, { type: "CancelGame" });

    if (slotSnap.exists() && (slotSnap.data() as { gameId?: string }).gameId === game.id) {
      tx.delete(slotRef);
    }

    return result.game;
  });
}

const DELETE_BATCH_LIMIT = 450;

export type DeleteHistoryGameStep = "playerMissions" | "subcollections" | "gameCode" | "game";

async function deleteDocumentRefsInBatches(db: Firestore, refs: DocumentReference[]): Promise<void> {
  for (let i = 0; i < refs.length; i += DELETE_BATCH_LIMIT) {
    const batch = writeBatch(db);
    for (const ref of refs.slice(i, i + DELETE_BATCH_LIMIT)) {
      batch.delete(ref);
    }
    await batch.commit();
  }
}

/**
 * Permanently delete an Archived or Cancelled Game and all Game-owned records.
 * Retains the root Game document until all dependent subcollections and its
 * gameCode mapping are gone so interrupted cleanup stays authorized and resumable.
 */
export async function deleteHostHistoryGame(
  db: Firestore,
  hostUid: string,
  gameId: string,
  options?: {
    onBeforeStep?: (step: DeleteHistoryGameStep) => void | Promise<void>;
  }
): Promise<void> {
  const game = await getHostGame(db, gameId);
  if (!game) {
    throw new Error("Game does not exist");
  }
  const eligibility = canDeleteHistoryGame(game, hostUid);
  if (!eligibility.ok) {
    throw new Error(eligibility.reason);
  }

  const [playersSnap, submissionsSnap, accusationsSnap, activityLogSnap, catalogSnap, uidLocksSnap] = await Promise.all(
    [
      getDocs(collection(db, "games", gameId, "players")),
      getDocs(collection(db, "games", gameId, "submissions")),
      getDocs(collection(db, "games", gameId, "accusations")),
      getDocs(collection(db, "games", gameId, "activityLog")),
      getDocs(collection(db, "games", gameId, "catalog")),
      getDocs(collection(db, "games", gameId, "uidLocks")),
    ]
  );

  // Discover every Player id that could own playerMissions items before deleting players/logs.
  const playerIds = new Set<string>(playersSnap.docs.map((item) => item.id));
  const addId = (value: unknown) => {
    if (typeof value === "string" && value.length > 0) {
      playerIds.add(value);
    }
  };
  for (const item of submissionsSnap.docs) {
    const data = item.data() as { playerId?: unknown };
    addId(data.playerId);
  }
  for (const item of accusationsSnap.docs) {
    const data = item.data() as { accuserPlayerId?: unknown; accusedPlayerId?: unknown };
    addId(data.accuserPlayerId);
    addId(data.accusedPlayerId);
  }
  for (const item of activityLogSnap.docs) {
    const data = item.data() as { playerId?: unknown; accuserPlayerId?: unknown; accusedPlayerId?: unknown };
    addId(data.playerId);
    addId(data.accuserPlayerId);
    addId(data.accusedPlayerId);
  }

  const playerMissionSnaps = await Promise.all(
    Array.from(playerIds).map((playerId) =>
      getDocs(collection(db, "games", gameId, "playerMissions", playerId, "items"))
    )
  );
  const playerMissionRefs = playerMissionSnaps.flatMap((snap) => snap.docs.map((item) => item.ref));

  await options?.onBeforeStep?.("playerMissions");
  await deleteDocumentRefsInBatches(db, playerMissionRefs);

  // Delete dependent subcollections only after playerMissions items are cleared so retries remain discoverable.
  const subcollectionRefs: DocumentReference[] = [
    ...submissionsSnap.docs.map((item) => item.ref),
    ...accusationsSnap.docs.map((item) => item.ref),
    ...catalogSnap.docs.map((item) => item.ref),
    ...activityLogSnap.docs.map((item) => item.ref),
    ...uidLocksSnap.docs.map((item) => item.ref),
    ...playersSnap.docs.map((item) => item.ref),
  ];

  await options?.onBeforeStep?.("subcollections");
  await deleteDocumentRefsInBatches(db, subcollectionRefs);

  await options?.onBeforeStep?.("gameCode");
  const codeRef = gameCodeRef(db, game.gameCode);
  const codeSnap = await getDoc(codeRef);
  if (codeSnap.exists() && (codeSnap.data() as { gameId?: unknown }).gameId === gameId) {
    await deleteDoc(codeRef);
  }

  await options?.onBeforeStep?.("game");
  await deleteDoc(gameRef(db, gameId));
}

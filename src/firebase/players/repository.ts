import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  where,
  writeBatch,
  type Firestore,
  type Unsubscribe,
} from "firebase/firestore";
import { applyPlayerCommand, nicknameKey } from "../../domain/game/applyPlayerCommand";
import type { Game, Player } from "../../domain/game/types";
import { appendActivityLogAction } from "../activityLog/repository";
import { fromGameDocument, type GameDocument } from "../games/mapGame";
import { fromPlayerDocument, toPlayerDocument, type PlayerDocument } from "./mapPlayer";

function gameRef(db: Firestore, gameId: string) {
  return doc(db, "games", gameId);
}

function gameCodeRef(db: Firestore, gameCode: string) {
  return doc(db, "gameCodes", gameCode);
}

function playersCollection(db: Firestore, gameId: string) {
  return collection(db, "games", gameId, "players");
}

function playerRef(db: Firestore, gameId: string, playerId: string) {
  return doc(db, "games", gameId, "players", playerId);
}

function uidLockRef(db: Firestore, gameId: string, uid: string) {
  return doc(db, "games", gameId, "uidLocks", uid);
}

export type GameCodeLookup = {
  gameId: string;
  hostUid: string;
};

export async function lookupGameByCode(db: Firestore, gameCode: string): Promise<GameCodeLookup | null> {
  const snapshot = await getDoc(gameCodeRef(db, gameCode.trim().toUpperCase()));
  if (!snapshot.exists()) {
    return null;
  }

  const data = snapshot.data() as { gameId?: string; hostUid?: string };
  if (!data.gameId || !data.hostUid) {
    return null;
  }

  return { gameId: data.gameId, hostUid: data.hostUid };
}

export async function getOpenGame(db: Firestore, gameId: string): Promise<Game | null> {
  const snapshot = await getDoc(gameRef(db, gameId));
  if (!snapshot.exists()) {
    return null;
  }

  const game = fromGameDocument(snapshot.id, snapshot.data() as GameDocument);
  if (
    game.phase !== "Lobby" &&
    game.phase !== "MissionCheck" &&
    game.phase !== "InProgress" &&
    game.phase !== "Reveal" &&
    game.phase !== "Results" &&
    game.phase !== "Archived" &&
    game.phase !== "Cancelled"
  ) {
    return null;
  }

  return game;
}

export async function listPlayers(db: Firestore, gameId: string): Promise<Player[]> {
  const snapshot = await getDocs(playersCollection(db, gameId));
  return snapshot.docs.map((item) => fromPlayerDocument(item.id, item.data() as PlayerDocument));
}

export function subscribePlayers(db: Firestore, gameId: string, onPlayers: (players: Player[]) => void): Unsubscribe {
  return onSnapshot(
    playersCollection(db, gameId),
    (snapshot) => {
      onPlayers(snapshot.docs.map((item) => fromPlayerDocument(item.id, item.data() as PlayerDocument)));
    },
    () => {
      onPlayers([]);
    }
  );
}

export function subscribeJoinableGame(db: Firestore, gameId: string, onGame: (game: Game | null) => void): Unsubscribe {
  return onSnapshot(
    gameRef(db, gameId),
    (snapshot) => {
      if (!snapshot.exists()) {
        onGame(null);
        return;
      }
      onGame(fromGameDocument(snapshot.id, snapshot.data() as GameDocument));
    },
    () => {
      onGame(null);
    }
  );
}

export async function findSeatForUid(db: Firestore, gameId: string, uid: string): Promise<Player | null> {
  const snapshot = await getDocs(query(playersCollection(db, gameId), where("uid", "==", uid)));
  const first = snapshot.docs[0];
  if (!first) {
    return null;
  }
  return fromPlayerDocument(first.id, first.data() as PlayerDocument);
}

export async function joinOrClaimPlayer(
  db: Firestore,
  game: Game,
  input: {
    uid: string;
    nickname: string;
    avatarId: string;
  }
): Promise<Player> {
  const playerId = nicknameKey(input.nickname);

  return runTransaction(db, async (tx) => {
    const gameSnap = await tx.get(gameRef(db, game.id));
    if (!gameSnap.exists()) {
      throw new Error("Game does not exist");
    }
    const liveGame = fromGameDocument(gameSnap.id, gameSnap.data() as GameDocument);

    const lockSnap = await tx.get(uidLockRef(db, game.id, input.uid));
    if (lockSnap.exists()) {
      const lockedPlayerId = (lockSnap.data() as { playerId?: string }).playerId;
      if (!lockedPlayerId) {
        throw new Error("This device already has a Player seat");
      }
      const seatSnap = await tx.get(playerRef(db, game.id, lockedPlayerId));
      if (!seatSnap.exists()) {
        throw new Error("This device already has a Player seat");
      }
      return fromPlayerDocument(seatSnap.id, seatSnap.data() as PlayerDocument);
    }

    const seatSnap = await tx.get(playerRef(db, game.id, playerId));
    const knownPlayers: Player[] = seatSnap.exists()
      ? [fromPlayerDocument(seatSnap.id, seatSnap.data() as PlayerDocument)]
      : [];

    if (seatSnap.exists()) {
      const existing = knownPlayers[0];
      if (existing?.uid) {
        throw new Error("Nickname is already taken");
      }

      const result = applyPlayerCommand(
        { game: liveGame, players: knownPlayers },
        {
          type: "ClaimPlayerSeat",
          playerId,
          uid: input.uid,
        }
      );
      if (!result.ok) {
        throw new Error(result.reason);
      }
      const claimed = result.players.find((player) => player.id === playerId);
      if (!claimed?.uid) {
        throw new Error("Claimed Player seat missing");
      }
      tx.update(playerRef(db, game.id, playerId), { uid: claimed.uid });
      tx.set(uidLockRef(db, game.id, claimed.uid), { playerId });
      appendActivityLogAction(tx, db, game.id, {
        type: "ClaimPlayerSeat",
        playerId: claimed.id,
        nickname: claimed.nickname,
      });
      return claimed;
    }

    const result = applyPlayerCommand(
      { game: liveGame, players: knownPlayers },
      {
        type: "JoinPlayer",
        uid: input.uid,
        nickname: input.nickname,
        avatarId: input.avatarId,
      }
    );
    if (!result.ok) {
      throw new Error(result.reason);
    }
    const joined = result.players.find((player) => player.id === playerId);
    if (!joined?.uid) {
      throw new Error("Joined Player seat missing");
    }

    tx.set(playerRef(db, game.id, joined.id), toPlayerDocument(joined));
    tx.set(uidLockRef(db, game.id, joined.uid), { playerId: joined.id });
    appendActivityLogAction(tx, db, game.id, {
      type: "JoinPlayer",
      playerId: joined.id,
      nickname: joined.nickname,
    });
    return joined;
  });
}

export async function kickPlayer(db: Firestore, game: Game, playerId: string): Promise<Player[]> {
  const players = await listPlayers(db, game.id);
  const existing = players.find((player) => player.id === playerId);
  const result = applyPlayerCommand({ game, players }, { type: "KickPlayer", playerId });
  if (!result.ok) {
    throw new Error(result.reason);
  }

  const batch = writeBatch(db);
  batch.delete(playerRef(db, game.id, playerId));
  if (existing?.uid) {
    batch.delete(uidLockRef(db, game.id, existing.uid));
  }
  if (existing) {
    appendActivityLogAction(batch, db, game.id, {
      type: "KickPlayer",
      playerId: existing.id,
      nickname: existing.nickname,
    });
  }
  await batch.commit();
  return result.players;
}

export async function reissuePlayerAccess(db: Firestore, game: Game, playerId: string): Promise<Player[]> {
  const players = await listPlayers(db, game.id);
  const existing = players.find((player) => player.id === playerId);
  const result = applyPlayerCommand({ game, players }, { type: "ReissuePlayerAccess", playerId });
  if (!result.ok) {
    throw new Error(result.reason);
  }

  const batch = writeBatch(db);
  batch.update(playerRef(db, game.id, playerId), { uid: null });
  if (existing?.uid) {
    batch.delete(uidLockRef(db, game.id, existing.uid));
  }
  if (existing) {
    appendActivityLogAction(batch, db, game.id, {
      type: "ReissuePlayerAccess",
      playerId: existing.id,
      nickname: existing.nickname,
    });
  }
  await batch.commit();
  return result.players;
}

export async function confirmPlayerMissions(db: Firestore, game: Game, player: Player): Promise<Player> {
  const players = await listPlayers(db, game.id);
  const result = applyPlayerCommand({ game, players }, { type: "ConfirmMissions", playerId: player.id });
  if (!result.ok) {
    throw new Error(result.reason);
  }
  const updated = result.players.find((seat) => seat.id === player.id);
  if (!updated) {
    throw new Error("Player does not exist");
  }

  const batch = writeBatch(db);
  batch.update(playerRef(db, game.id, player.id), { missionsConfirmed: true });
  appendActivityLogAction(batch, db, game.id, {
    type: "ConfirmMissions",
    playerId: updated.id,
    nickname: updated.nickname,
  });
  await batch.commit();
  return updated;
}

export async function revokePlayerConfirmMissions(db: Firestore, game: Game, player: Player): Promise<Player> {
  const players = await listPlayers(db, game.id);
  const result = applyPlayerCommand({ game, players }, { type: "RevokeConfirmMissions", playerId: player.id });
  if (!result.ok) {
    throw new Error(result.reason);
  }
  const updated = result.players.find((seat) => seat.id === player.id);
  if (!updated) {
    throw new Error("Player does not exist");
  }

  const batch = writeBatch(db);
  batch.update(playerRef(db, game.id, player.id), { missionsConfirmed: false });
  appendActivityLogAction(batch, db, game.id, {
    type: "RevokeConfirmMissions",
    playerId: updated.id,
    nickname: updated.nickname,
  });
  await batch.commit();
  return updated;
}

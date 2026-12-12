import { isPresetAvatarId } from "./avatars";
import { isUnfinishedPhase, type Game, type Player, type PlayerCommand, type PlayerCommandResult } from "./types";

export type PlayerCommandContext = {
  game: Game;
  players: Player[];
};

function normalizeNickname(nickname: string): string {
  return nickname.trim();
}

export function nicknameKey(nickname: string): string {
  return normalizeNickname(nickname).toLocaleLowerCase();
}

function findById(players: Player[], playerId: string): Player | undefined {
  return players.find((player) => player.id === playerId);
}

function findByUid(players: Player[], uid: string): Player | undefined {
  return players.find((player) => player.uid === uid);
}

function nicknameTaken(players: Player[], nickname: string, exceptPlayerId?: string): boolean {
  const key = nicknameKey(nickname);
  return players.some((player) => player.id !== exceptPlayerId && nicknameKey(player.nickname) === key);
}

export function applyPlayerCommand(context: PlayerCommandContext, command: PlayerCommand): PlayerCommandResult {
  const { game, players } = context;

  switch (command.type) {
    case "JoinPlayer": {
      if (game.phase !== "Lobby") {
        return { ok: false, reason: "Players can only join during Lobby" };
      }

      const uid = command.uid.trim();
      const nickname = normalizeNickname(command.nickname);
      const avatarId = command.avatarId.trim();
      const playerId = nicknameKey(nickname);

      if (!uid) {
        return { ok: false, reason: "uid is required" };
      }
      if (!nickname) {
        return { ok: false, reason: "nickname is required" };
      }
      if (nickname.length > 24) {
        return { ok: false, reason: "nickname is too long" };
      }
      if (!isPresetAvatarId(avatarId)) {
        return { ok: false, reason: "avatarId must be a preset avatar" };
      }
      if (findById(players, playerId) || nicknameTaken(players, nickname)) {
        return { ok: false, reason: "Nickname is already taken" };
      }
      if (findByUid(players, uid)) {
        return {
          ok: false,
          reason: "This device already has a Player seat",
        };
      }

      return {
        ok: true,
        players: [
          ...players,
          {
            id: playerId,
            uid,
            nickname,
            avatarId,
            score: 0,
            missionsConfirmed: false,
            missionReassignCount: 0,
          },
        ],
      };
    }

    case "KickPlayer": {
      if (game.phase !== "Lobby") {
        return { ok: false, reason: "Players can only be kicked during Lobby" };
      }
      const existing = findById(players, command.playerId);
      if (!existing) {
        return { ok: false, reason: "Player does not exist" };
      }

      return {
        ok: true,
        players: players.filter((player) => player.id !== command.playerId),
      };
    }

    case "ReissuePlayerAccess": {
      if (!isUnfinishedPhase(game.phase)) {
        return { ok: false, reason: `${game.phase} Game cannot be modified` };
      }
      const existing = findById(players, command.playerId);
      if (!existing) {
        return { ok: false, reason: "Player does not exist" };
      }
      if (existing.uid === null) {
        return {
          ok: false,
          reason: "Player access is already open for claim",
        };
      }

      return {
        ok: true,
        players: players.map((player) => (player.id === command.playerId ? { ...player, uid: null } : player)),
      };
    }

    case "ClaimPlayerSeat": {
      if (game.phase === "Setup" || !isUnfinishedPhase(game.phase)) {
        return { ok: false, reason: "Player seat cannot be claimed in this phase" };
      }
      const uid = command.uid.trim();
      if (!uid) {
        return { ok: false, reason: "uid is required" };
      }

      const existing = findById(players, command.playerId);
      if (!existing) {
        return { ok: false, reason: "Player does not exist" };
      }
      if (existing.uid !== null) {
        return {
          ok: false,
          reason: "Player seat is not open for claim",
        };
      }
      if (findByUid(players, uid)) {
        return {
          ok: false,
          reason: "This device already has a Player seat",
        };
      }

      return {
        ok: true,
        players: players.map((player) => (player.id === command.playerId ? { ...player, uid } : player)),
      };
    }

    case "ConfirmMissions": {
      if (game.phase !== "MissionCheck") {
        return { ok: false, reason: "Missions can only be confirmed during Mission Check" };
      }
      const existing = findById(players, command.playerId);
      if (!existing) {
        return { ok: false, reason: "Player does not exist" };
      }
      if (existing.missionsConfirmed) {
        return { ok: false, reason: "Missions are already confirmed" };
      }

      return {
        ok: true,
        players: players.map((player) =>
          player.id === command.playerId ? { ...player, missionsConfirmed: true } : player
        ),
      };
    }

    case "RevokeConfirmMissions": {
      if (game.phase !== "MissionCheck") {
        return { ok: false, reason: "Mission confirmation can only be revoked during Mission Check" };
      }
      const existing = findById(players, command.playerId);
      if (!existing) {
        return { ok: false, reason: "Player does not exist" };
      }
      if (!existing.missionsConfirmed) {
        return { ok: false, reason: "Missions are not confirmed" };
      }

      return {
        ok: true,
        players: players.map((player) =>
          player.id === command.playerId ? { ...player, missionsConfirmed: false } : player
        ),
      };
    }
  }
}

export function findPlayerByUid(players: Player[], uid: string): Player | undefined {
  return findByUid(players, uid);
}

export function findClaimablePlayerByNickname(players: Player[], nickname: string): Player | undefined {
  const key = nicknameKey(nickname);
  return players.find((player) => player.uid === null && nicknameKey(player.nickname) === key);
}

import type { Accusation, AccusationCommand, AccusationCommandResult, Game, GameMission, Player } from "./types";

export const ACCUSATION_SUCCESS_POINTS = 5;
export const ACCUSATION_FAILURE_POINTS = 10;
export const MAX_ACCUSATIONS_PER_PLAYER = 3;

export type AccusationCommandContext = {
  game: Game;
  players: Player[];
  missions: GameMission[];
  accusations: Accusation[];
};

function findAccusation(accusations: Accusation[], accusationId: string): Accusation | undefined {
  return accusations.find((accusation) => accusation.id === accusationId);
}

function findMission(missions: GameMission[], missionId: string): GameMission | undefined {
  return missions.find((mission) => mission.id === missionId);
}

function findPlayer(players: Player[], playerId: string): Player | undefined {
  return players.find((player) => player.id === playerId);
}

function replaceAccusation(accusations: Accusation[], next: Accusation): Accusation[] {
  return accusations.map((accusation) => (accusation.id === next.id ? next : accusation));
}

function replacePlayer(players: Player[], next: Player): Player[] {
  return players.map((player) => (player.id === next.id ? next : player));
}

function replaceMission(missions: GameMission[], next: GameMission): GameMission[] {
  return missions.map((mission) => (mission.id === next.id ? next : mission));
}

function accusationCountForPlayer(accusations: Accusation[], accuserPlayerId: string): number {
  return accusations.filter((accusation) => accusation.accuserPlayerId === accuserPlayerId).length;
}

function correctCatch(missions: GameMission[], accusedPlayerId: string, missionId: string): GameMission | undefined {
  const held = findMission(missions, missionId);
  if (!held || held.holderPlayerId !== accusedPlayerId || held.voided) {
    return undefined;
  }
  return held;
}

export function applyAccusationCommand(
  context: AccusationCommandContext,
  command: AccusationCommand
): AccusationCommandResult {
  const { game, players, missions, accusations } = context;

  switch (command.type) {
    case "CreateAccusation": {
      if (game.phase !== "InProgress") {
        return {
          ok: false,
          reason: "Accusations can only be created while In Progress",
        };
      }
      if (game.paused) {
        return {
          ok: false,
          reason: "Accusations are blocked while the Game is paused",
        };
      }

      const accusationId = command.accusationId.trim();
      const accuserPlayerId = command.accuserPlayerId.trim();
      const accusedPlayerId = command.accusedPlayerId.trim();
      const missionId = command.missionId.trim();
      if (!accusationId) {
        return { ok: false, reason: "accusationId is required" };
      }
      if (!accuserPlayerId) {
        return { ok: false, reason: "accuserPlayerId is required" };
      }
      if (!accusedPlayerId) {
        return { ok: false, reason: "accusedPlayerId is required" };
      }
      if (!missionId) {
        return { ok: false, reason: "missionId is required" };
      }
      if (accuserPlayerId === accusedPlayerId) {
        return { ok: false, reason: "Cannot accuse yourself" };
      }
      if (!findPlayer(players, accuserPlayerId)) {
        return { ok: false, reason: "Accuser does not exist" };
      }
      if (!findPlayer(players, accusedPlayerId)) {
        return { ok: false, reason: "Accused Player does not exist" };
      }
      if (!findMission(missions, missionId)) {
        return { ok: false, reason: "Mission is not in the Catalog" };
      }
      if (findAccusation(accusations, accusationId)) {
        return { ok: false, reason: "Accusation already exists" };
      }
      if (accusationCountForPlayer(accusations, accuserPlayerId) >= MAX_ACCUSATIONS_PER_PLAYER) {
        return {
          ok: false,
          reason: `Each Player may make at most ${MAX_ACCUSATIONS_PER_PLAYER} Accusations per Game`,
        };
      }

      return {
        ok: true,
        players,
        missions,
        accusations: [
          ...accusations,
          {
            id: accusationId,
            accuserPlayerId,
            accusedPlayerId,
            missionId,
            status: "pending",
          },
        ],
      };
    }

    case "ResolveAccusation": {
      if (game.phase !== "InProgress") {
        return {
          ok: false,
          reason: "Accusations can only be resolved while In Progress",
        };
      }

      const existing = findAccusation(accusations, command.accusationId);
      if (!existing) {
        return { ok: false, reason: "Accusation does not exist" };
      }
      if (existing.status !== "pending") {
        return {
          ok: false,
          reason: "Only pending Accusations can be resolved",
        };
      }

      const accuser = findPlayer(players, existing.accuserPlayerId);
      if (!accuser) {
        return { ok: false, reason: "Accuser does not exist" };
      }

      const caught = correctCatch(missions, existing.accusedPlayerId, existing.missionId);

      if (caught) {
        return {
          ok: true,
          players: replacePlayer(players, {
            ...accuser,
            score: accuser.score + ACCUSATION_SUCCESS_POINTS,
          }),
          missions: replaceMission(missions, {
            ...caught,
            voided: true,
          }),
          accusations: replaceAccusation(accusations, {
            ...existing,
            status: "upheld",
          }),
        };
      }

      return {
        ok: true,
        players: replacePlayer(players, {
          ...accuser,
          score: accuser.score - ACCUSATION_FAILURE_POINTS,
        }),
        missions,
        accusations: replaceAccusation(accusations, {
          ...existing,
          status: "dismissed",
        }),
      };
    }

    case "UpholdAccusation": {
      if (game.phase !== "InProgress") {
        return {
          ok: false,
          reason: "Accusations can only be upheld while In Progress",
        };
      }

      const existing = findAccusation(accusations, command.accusationId);
      if (!existing) {
        return { ok: false, reason: "Accusation does not exist" };
      }
      if (existing.status !== "pending") {
        return {
          ok: false,
          reason: "Only pending Accusations can be upheld",
        };
      }

      const accuser = findPlayer(players, existing.accuserPlayerId);
      if (!accuser) {
        return { ok: false, reason: "Accuser does not exist" };
      }

      const caught = correctCatch(missions, existing.accusedPlayerId, existing.missionId);
      if (!caught) {
        return {
          ok: false,
          reason: "Accused Player does not hold this Mission",
        };
      }

      return {
        ok: true,
        players: replacePlayer(players, {
          ...accuser,
          score: accuser.score + ACCUSATION_SUCCESS_POINTS,
        }),
        missions: replaceMission(missions, {
          ...caught,
          voided: true,
        }),
        accusations: replaceAccusation(accusations, {
          ...existing,
          status: "upheld",
        }),
      };
    }

    case "DismissAccusation": {
      if (game.phase !== "InProgress") {
        return {
          ok: false,
          reason: "Accusations can only be dismissed while In Progress",
        };
      }

      const existing = findAccusation(accusations, command.accusationId);
      if (!existing) {
        return { ok: false, reason: "Accusation does not exist" };
      }
      if (existing.status !== "pending") {
        return {
          ok: false,
          reason: "Only pending Accusations can be dismissed",
        };
      }

      const accuser = findPlayer(players, existing.accuserPlayerId);
      if (!accuser) {
        return { ok: false, reason: "Accuser does not exist" };
      }

      return {
        ok: true,
        players: replacePlayer(players, {
          ...accuser,
          score: accuser.score - ACCUSATION_FAILURE_POINTS,
        }),
        missions,
        accusations: replaceAccusation(accusations, {
          ...existing,
          status: "dismissed",
        }),
      };
    }
  }
}

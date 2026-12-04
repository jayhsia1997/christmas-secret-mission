import type {
  Accusation,
  AccusationCommand,
  AccusationCommandResult,
  Game,
  GameMission,
  Player,
  Submission,
} from "./types";

export type AccusationCommandContext = {
  game: Game;
  players: Player[];
  missions: GameMission[];
  submissions: Submission[];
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

function hasBlockingSubmission(submissions: Submission[], missionId: string): boolean {
  return submissions.some(
    (submission) =>
      submission.missionId === missionId && (submission.status === "pending" || submission.status === "approved")
  );
}

function isOpenForAccusation(mission: GameMission, submissions: Submission[]): boolean {
  return !mission.voided && !hasBlockingSubmission(submissions, mission.id);
}

function correctCatch(
  missions: GameMission[],
  submissions: Submission[],
  accusedPlayerId: string,
  missionId: string
): GameMission | undefined {
  const held = findMission(missions, missionId);
  if (!held || held.holderPlayerId !== accusedPlayerId || !isOpenForAccusation(held, submissions)) {
    return undefined;
  }
  return held;
}

export function applyAccusationCommand(
  context: AccusationCommandContext,
  command: AccusationCommand
): AccusationCommandResult {
  const { game, players, missions, submissions, accusations } = context;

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
      const catalogMission = findMission(missions, missionId);
      if (!catalogMission) {
        return { ok: false, reason: "Mission is not in the Catalog" };
      }
      if (!isOpenForAccusation(catalogMission, submissions)) {
        return { ok: false, reason: "Mission is no longer open for Accusation" };
      }
      if (findAccusation(accusations, accusationId)) {
        return { ok: false, reason: "Accusation already exists" };
      }
      if (accusationCountForPlayer(accusations, accuserPlayerId) >= game.accusationLimit) {
        return {
          ok: false,
          reason: `Each Player may make at most ${game.accusationLimit} Accusations per Game`,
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

      const caught = correctCatch(missions, submissions, existing.accusedPlayerId, existing.missionId);

      if (caught) {
        return {
          ok: true,
          players: replacePlayer(players, {
            ...accuser,
            score: accuser.score + game.accusationSuccessPoints,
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
          score: accuser.score - game.accusationFailurePoints,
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

      const caught = correctCatch(missions, submissions, existing.accusedPlayerId, existing.missionId);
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
          score: accuser.score + game.accusationSuccessPoints,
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
          score: accuser.score - game.accusationFailurePoints,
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

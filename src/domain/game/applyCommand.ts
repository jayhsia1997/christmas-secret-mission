import type {
  Difficulty,
  Game,
  GameCommand,
  GameCommandResult,
  GameMission,
  MissionBankEntry,
  Player,
  Prize,
} from "./types";
import {
  DEFAULT_ACCUSATION_FAILURE_POINTS,
  DEFAULT_ACCUSATION_LIMIT,
  DEFAULT_ACCUSATION_SUCCESS_POINTS,
  DEFAULT_SUGGESTED_DURATION_MINUTES,
  MAX_ACCUSATION_LIMIT,
} from "./types";

function isNonNegativeInt(value: number): boolean {
  return Number.isInteger(value) && value >= 0;
}

function isValidAccusationLimit(value: number): boolean {
  return Number.isInteger(value) && value >= 1 && value <= MAX_ACCUSATION_LIMIT;
}

function normalizePrizes(prizes: Prize[]): Prize[] | null {
  if (prizes.length !== 3) {
    return null;
  }

  const byRank = new Map(prizes.map((prize) => [prize.rank, prize]));
  const ranks: Array<1 | 2 | 3> = [1, 2, 3];
  const normalized: Prize[] = [];

  for (const rank of ranks) {
    const prize = byRank.get(rank);
    const name = prize?.name.trim() ?? "";
    if (!prize || name.length === 0) {
      return null;
    }

    const description = prize.description?.trim();
    normalized.push(description ? { rank, name, description } : { rank, name });
  }

  return normalized;
}

function hasConfiguredPrizes(prizes: Prize[]): boolean {
  return normalizePrizes(prizes) !== null;
}

const DIFFICULTIES: Difficulty[] = ["Easy", "Medium", "Hard"];

function shuffleInPlace<T>(items: T[], random: () => number): void {
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const tmp = items[i]!;
    items[i] = items[j]!;
    items[j] = tmp;
  }
}

function assignMissions(input: {
  players: Player[];
  missionBank: MissionBankEntry[];
  random: () => number;
}): GameMission[] | null {
  const byDifficulty: Record<Difficulty, MissionBankEntry[]> = {
    Easy: [],
    Medium: [],
    Hard: [],
  };

  for (const entry of input.missionBank) {
    byDifficulty[entry.difficulty].push(entry);
  }

  for (const difficulty of DIFFICULTIES) {
    if (byDifficulty[difficulty].length < input.players.length) {
      return null;
    }
    shuffleInPlace(byDifficulty[difficulty], input.random);
  }

  const seats = [...input.players];
  shuffleInPlace(seats, input.random);

  const missions: GameMission[] = [];
  for (let i = 0; i < seats.length; i += 1) {
    const holder = seats[i]!;
    for (const difficulty of DIFFICULTIES) {
      const entry = byDifficulty[difficulty][i]!;
      missions.push({
        id: entry.id,
        bankId: entry.id,
        difficulty: entry.difficulty,
        points: entry.points,
        descriptionEn: entry.descriptionEn,
        descriptionZh: entry.descriptionZh,
        holderPlayerId: holder.id,
        voided: false,
      });
    }
  }

  return missions;
}

export function applyCommand(game: Game | null, command: GameCommand): GameCommandResult {
  switch (command.type) {
    case "CreateGame": {
      if (game) {
        return { ok: false, reason: "Game already exists" };
      }

      const hostUid = command.hostUid.trim();
      const gameCode = command.gameCode.trim();
      const gameId = command.gameId.trim();

      if (!hostUid) {
        return { ok: false, reason: "hostUid is required" };
      }
      if (!gameCode) {
        return { ok: false, reason: "gameCode is required" };
      }
      if (!gameId) {
        return { ok: false, reason: "gameId is required" };
      }

      return {
        ok: true,
        game: {
          id: gameId,
          hostUid,
          gameCode,
          phase: "Setup",
          prizes: [],
          prizeRecipients: null,
          paused: false,
          startedAtMs: null,
          suggestedDurationMinutes: DEFAULT_SUGGESTED_DURATION_MINUTES,
          accusationSuccessPoints: DEFAULT_ACCUSATION_SUCCESS_POINTS,
          accusationFailurePoints: DEFAULT_ACCUSATION_FAILURE_POINTS,
          accusationLimit: DEFAULT_ACCUSATION_LIMIT,
          closedAtMs: null,
        },
      };
    }

    case "ConfigureAccusationRewards": {
      if (!game) {
        return { ok: false, reason: "Game does not exist" };
      }
      if (game.phase !== "Setup") {
        return {
          ok: false,
          reason: "Accusation Rewards can only be configured during Setup",
        };
      }
      if (
        !isNonNegativeInt(command.successPoints) ||
        !isNonNegativeInt(command.failurePoints) ||
        !isValidAccusationLimit(command.accusationLimit)
      ) {
        return {
          ok: false,
          reason: "Accusation Rewards and Limit must be valid integers",
        };
      }

      return {
        ok: true,
        game: {
          ...game,
          accusationSuccessPoints: command.successPoints,
          accusationFailurePoints: command.failurePoints,
          accusationLimit: command.accusationLimit,
        },
      };
    }

    case "ConfigurePrizes": {
      if (!game) {
        return { ok: false, reason: "Game does not exist" };
      }
      if (game.phase !== "Setup") {
        return {
          ok: false,
          reason: "Prizes can only be configured during Setup",
        };
      }

      const prizes = normalizePrizes(command.prizes);
      if (!prizes) {
        return {
          ok: false,
          reason: "Prize name is required for ranks 1–3",
        };
      }

      return {
        ok: true,
        game: { ...game, prizes },
      };
    }

    case "OpenLobby": {
      if (!game) {
        return { ok: false, reason: "Game does not exist" };
      }
      if (game.phase !== "Setup") {
        return {
          ok: false,
          reason: "Lobby can only be opened from Setup",
        };
      }
      if (!hasConfiguredPrizes(game.prizes)) {
        return {
          ok: false,
          reason: "Prizes for ranks 1–3 are required before Lobby",
        };
      }

      return {
        ok: true,
        game: { ...game, phase: "Lobby" },
      };
    }

    case "AssignMissions": {
      if (!game) {
        return { ok: false, reason: "Game does not exist" };
      }
      if (game.phase !== "Lobby") {
        return {
          ok: false,
          reason: "Missions can only be assigned from Lobby",
        };
      }
      if (command.players.length === 0) {
        return {
          ok: false,
          reason: "At least one Player is required to assign Missions",
        };
      }

      const missions = assignMissions({
        players: command.players,
        missionBank: command.missionBank,
        random: command.random ?? Math.random,
      });
      if (!missions) {
        return {
          ok: false,
          reason: "Mission Bank does not have enough Missions for every Player",
        };
      }

      return {
        ok: true,
        game: {
          ...game,
          phase: "MissionCheck",
        },
        missions,
      };
    }

    case "StartInProgress": {
      if (!game) {
        return { ok: false, reason: "Game does not exist" };
      }
      if (game.phase !== "MissionCheck") {
        return {
          ok: false,
          reason: "In Progress can only be started from Mission Check",
        };
      }

      return {
        ok: true,
        game: {
          ...game,
          phase: "InProgress",
          startedAtMs: command.nowMs ?? Date.now(),
          suggestedDurationMinutes: game.suggestedDurationMinutes || DEFAULT_SUGGESTED_DURATION_MINUTES,
        },
      };
    }

    case "ArchiveGame": {
      if (!game) {
        return { ok: false, reason: "Game does not exist" };
      }
      if (game.phase !== "Results") {
        return {
          ok: false,
          reason: "Game can only be archived from Results",
        };
      }

      const closedAtMs = command.nowMs ?? Date.now();
      if (!Number.isInteger(closedAtMs) || closedAtMs < 0) {
        return {
          ok: false,
          reason: "closedAtMs must be a non-negative integer",
        };
      }

      return {
        ok: true,
        game: {
          ...game,
          phase: "Archived",
          closedAtMs,
        },
      };
    }

    case "CancelGame": {
      if (!game) {
        return { ok: false, reason: "Game does not exist" };
      }
      if (game.phase !== "Setup" && game.phase !== "Lobby" && game.phase !== "MissionCheck") {
        return {
          ok: false,
          reason: "Game can only be cancelled from Setup, Lobby, or Mission Check",
        };
      }

      const closedAtMs = command.nowMs ?? Date.now();
      if (!Number.isInteger(closedAtMs) || closedAtMs < 0) {
        return {
          ok: false,
          reason: "closedAtMs must be a non-negative integer",
        };
      }

      return {
        ok: true,
        game: {
          ...game,
          phase: "Cancelled",
          closedAtMs,
        },
      };
    }
  }
}

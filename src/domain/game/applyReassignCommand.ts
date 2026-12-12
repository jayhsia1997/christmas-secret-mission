import type { Game, GameMission, MissionBankEntry, Player } from "./types";
import { MAX_MISSION_REASSIGNS_PER_PLAYER } from "./types";

export type ReassignMissionCommand = {
  type: "ReassignMission";
  playerId: string;
  missionId: string;
  missionBank: MissionBankEntry[];
  /** Injected RNG in [0, 1); defaults to Math.random. */
  random?: () => number;
};

export type ReassignCommandContext = {
  game: Game;
  players: Player[];
  /** Current Mission Catalog (all Missions in play). */
  missions: GameMission[];
};

export type ReassignCommandRejection = {
  ok: false;
  reason: string;
};

export type ReassignCommandSuccess = {
  ok: true;
  players: Player[];
  missions: GameMission[];
  previousMissionId: string;
  missionId: string;
};

export type ReassignCommandResult = ReassignCommandSuccess | ReassignCommandRejection;

function pickReplacement(candidates: MissionBankEntry[], random: () => number): MissionBankEntry | null {
  if (candidates.length === 0) {
    return null;
  }
  const index = Math.floor(random() * candidates.length);
  return candidates[Math.min(index, candidates.length - 1)] ?? null;
}

/**
 * Host Reassign during Mission Check: replace one held Mission with a same-Difficulty
 * Catalog-unique bank text, clear Confirm Missions, and increment the Player's Reassign count.
 */
export function applyReassignCommand(
  context: ReassignCommandContext,
  command: ReassignMissionCommand
): ReassignCommandResult {
  const { game, players, missions } = context;

  if (game.phase !== "MissionCheck") {
    return { ok: false, reason: "Missions can only be reassigned during Mission Check" };
  }

  const player = players.find((seat) => seat.id === command.playerId);
  if (!player) {
    return { ok: false, reason: "Player does not exist" };
  }

  if (player.missionReassignCount >= MAX_MISSION_REASSIGNS_PER_PLAYER) {
    return {
      ok: false,
      reason: `Player already has ${MAX_MISSION_REASSIGNS_PER_PLAYER} Reassigns`,
    };
  }

  const target = missions.find((mission) => mission.id === command.missionId);
  if (!target) {
    return { ok: false, reason: "Mission is not in the Catalog" };
  }
  if (target.holderPlayerId !== player.id) {
    return { ok: false, reason: "Mission is not held by that Player" };
  }

  const catalogBankIds = new Set(missions.map((mission) => mission.bankId));
  const candidates = command.missionBank.filter(
    (entry) => entry.difficulty === target.difficulty && !catalogBankIds.has(entry.id)
  );
  const replacement = pickReplacement(candidates, command.random ?? Math.random);
  if (!replacement) {
    return {
      ok: false,
      reason: "No eligible replacement Mission of that Difficulty remains in the Mission Bank",
    };
  }

  const nextMission: GameMission = {
    id: replacement.id,
    bankId: replacement.id,
    difficulty: replacement.difficulty,
    points: replacement.points,
    descriptionEn: replacement.descriptionEn,
    descriptionZh: replacement.descriptionZh,
    holderPlayerId: player.id,
    voided: false,
  };

  return {
    ok: true,
    players: players.map((seat) =>
      seat.id === player.id
        ? {
            ...seat,
            missionsConfirmed: false,
            missionReassignCount: seat.missionReassignCount + 1,
          }
        : seat
    ),
    missions: missions.map((mission) => (mission.id === target.id ? nextMission : mission)),
    previousMissionId: target.id,
    missionId: nextMission.id,
  };
}

import type {
  Accusation,
  Game,
  HostLiveCommand,
  HostLiveCommandResult,
  Player,
  Submission,
} from "./types";

export type HostLiveCommandContext = {
  game: Game;
  players: Player[];
  submissions: Submission[];
  accusations: Accusation[];
};

function findPlayer(players: Player[], playerId: string): Player | undefined {
  return players.find((player) => player.id === playerId);
}

function replacePlayer(players: Player[], next: Player): Player[] {
  return players.map((player) => (player.id === next.id ? next : player));
}

function hasPendingQueues(submissions: Submission[], accusations: Accusation[]): boolean {
  return (
    submissions.some((submission) => submission.status === "pending") ||
    accusations.some((accusation) => accusation.status === "pending")
  );
}

function bulkDismissPending(submissions: Submission[], accusations: Accusation[]): {
  submissions: Submission[];
  accusations: Accusation[];
} {
  return {
    submissions: submissions.map((submission) =>
      submission.status === "pending" ? { ...submission, status: "rejected" } : submission,
    ),
    accusations: accusations.map((accusation) =>
      accusation.status === "pending" ? { ...accusation, status: "dismissed" } : accusation,
    ),
  };
}

export function applyHostLiveCommand(
  context: HostLiveCommandContext,
  command: HostLiveCommand,
): HostLiveCommandResult {
  const { game, players, submissions, accusations } = context;

  switch (command.type) {
    case "PauseGame": {
      if (game.phase !== "InProgress") {
        return {
          ok: false,
          reason: "Game can only be paused while In Progress",
        };
      }
      if (game.paused) {
        return { ok: false, reason: "Game is already paused" };
      }

      return {
        ok: true,
        game: { ...game, paused: true },
        players,
        submissions,
        accusations,
      };
    }

    case "ResumeGame": {
      if (game.phase !== "InProgress") {
        return {
          ok: false,
          reason: "Game can only be resumed while In Progress",
        };
      }
      if (!game.paused) {
        return { ok: false, reason: "Game is not paused" };
      }

      return {
        ok: true,
        game: { ...game, paused: false },
        players,
        submissions,
        accusations,
      };
    }

    case "AdjustScore": {
      if (game.phase !== "InProgress") {
        return {
          ok: false,
          reason: "Score can only be adjusted while In Progress",
        };
      }

      const playerId = command.playerId.trim();
      if (!playerId) {
        return { ok: false, reason: "playerId is required" };
      }
      if (!Number.isInteger(command.delta) || command.delta === 0) {
        return {
          ok: false,
          reason: "Score adjustment delta must be a non-zero integer",
        };
      }

      const seat = findPlayer(players, playerId);
      if (!seat) {
        return { ok: false, reason: "Player does not exist" };
      }

      return {
        ok: true,
        game,
        players: replacePlayer(players, {
          ...seat,
          score: seat.score + command.delta,
        }),
        submissions,
        accusations,
      };
    }

    case "EndInProgress": {
      if (game.phase !== "InProgress") {
        return {
          ok: false,
          reason: "Game can only be ended while In Progress",
        };
      }

      if (!command.bulkDismissPending && hasPendingQueues(submissions, accusations)) {
        return {
          ok: false,
          reason: "Pending Submissions or Accusations remain",
        };
      }

      const cleared = command.bulkDismissPending
        ? bulkDismissPending(submissions, accusations)
        : { submissions, accusations };

      return {
        ok: true,
        game: { ...game, phase: "Reveal", paused: false },
        players,
        submissions: cleared.submissions,
        accusations: cleared.accusations,
      };
    }
  }
}

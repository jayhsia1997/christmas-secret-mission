import { defaultPrizeRecipients } from "./defaultPrizeRecipients";
import type {
  Game,
  Player,
  PrizeRecipient,
  RevealResultsCommand,
  RevealResultsCommandResult,
} from "./types";

export type RevealResultsCommandContext = {
  game: Game;
  players: Player[];
};

function normalizeRecipients(recipients: PrizeRecipient[], players: Player[]): PrizeRecipient[] | null {
  const expectedCount = Math.min(3, players.length);
  if (expectedCount === 0 || recipients.length !== expectedCount) {
    return null;
  }

  const byRank = new Map(recipients.map((recipient) => [recipient.rank, recipient]));
  const playerIds = new Set(players.map((player) => player.id));
  const seen = new Set<string>();
  const normalized: PrizeRecipient[] = [];

  for (let rank = 1; rank <= expectedCount; rank += 1) {
    const typedRank = rank as 1 | 2 | 3;
    const recipient = byRank.get(typedRank);
    const playerId = recipient?.playerId.trim() ?? "";
    if (!recipient || !playerId || !playerIds.has(playerId) || seen.has(playerId)) {
      return null;
    }
    seen.add(playerId);
    normalized.push({ rank: typedRank, playerId });
  }

  return normalized;
}

export function applyRevealResultsCommand(
  context: RevealResultsCommandContext,
  command: RevealResultsCommand,
): RevealResultsCommandResult {
  const { game, players } = context;

  switch (command.type) {
    case "OverridePrizeRecipients": {
      if (game.phase !== "Reveal") {
        return {
          ok: false,
          reason: "Prize recipients can only be overridden during Reveal",
        };
      }

      const recipients = normalizeRecipients(command.recipients, players);
      if (!recipients) {
        return {
          ok: false,
          reason: "Prize recipients must name distinct existing Players for ranks 1–3",
        };
      }

      return {
        ok: true,
        game: { ...game, prizeRecipients: recipients },
        players,
      };
    }

    case "ShowResults": {
      if (game.phase !== "Reveal") {
        return {
          ok: false,
          reason: "Results can only be shown from Reveal",
        };
      }

      if (players.length === 0) {
        return {
          ok: false,
          reason: "At least one Player is required for Results",
        };
      }

      const source = command.recipients ?? game.prizeRecipients ?? defaultPrizeRecipients(players);
      const prizeRecipients = normalizeRecipients(source, players);
      if (!prizeRecipients) {
        return {
          ok: false,
          reason: "Prize recipients must name distinct existing Players for ranks 1–3",
        };
      }

      return {
        ok: true,
        game: {
          ...game,
          phase: "Results",
          prizeRecipients,
        },
        players,
      };
    }
  }
}

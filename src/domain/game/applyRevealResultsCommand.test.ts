import { describe, expect, it } from "vitest";
import { applyRevealResultsCommand } from "./applyRevealResultsCommand";
import type { Game, Player } from "./types";
import {
  DEFAULT_ACCUSATION_FAILURE_POINTS,
  DEFAULT_ACCUSATION_LIMIT,
  DEFAULT_ACCUSATION_SUCCESS_POINTS,
} from "./types";

function game(overrides: Partial<Game> = {}): Game {
  return {
    id: "game-1",
    hostUid: "host-1",
    gameCode: "AB12CD",
    phase: "Reveal",
    prizes: [
      { rank: 1, name: "Gold" },
      { rank: 2, name: "Silver" },
      { rank: 3, name: "Bronze" },
    ],
    prizeRecipients: null,
    paused: false,
    startedAtMs: 1_700_000_000_000,
    suggestedDurationMinutes: 60,
    accusationSuccessPoints: DEFAULT_ACCUSATION_SUCCESS_POINTS,
    accusationFailurePoints: DEFAULT_ACCUSATION_FAILURE_POINTS,
    accusationLimit: DEFAULT_ACCUSATION_LIMIT,
    closedAtMs: null,
    ...overrides,
  };
}

function player(id: string, score = 0): Player {
  return {
    id,
    uid: `uid-${id}`,
    nickname: id,
    avatarId: "holly",
    score,
    missionsConfirmed: false,
    missionReassignCount: 0,
  };
}

describe("applyRevealResultsCommand", () => {
  it("stores Host Prize recipient overrides during Reveal", () => {
    const players = [player("alice", 10), player("bob", 40), player("cara", 25)];
    const result = applyRevealResultsCommand(
      { game: game(), players },
      {
        type: "OverridePrizeRecipients",
        recipients: [
          { rank: 1, playerId: "cara" },
          { rank: 2, playerId: "alice" },
          { rank: 3, playerId: "bob" },
        ],
      }
    );

    expect(result).toEqual({
      ok: true,
      game: game({
        prizeRecipients: [
          { rank: 1, playerId: "cara" },
          { rank: 2, playerId: "alice" },
          { rank: 3, playerId: "bob" },
        ],
      }),
      players,
    });
  });

  it("rejects OverridePrizeRecipients outside Reveal", () => {
    expect(
      applyRevealResultsCommand(
        {
          game: game({ phase: "Results" }),
          players: [player("alice"), player("bob"), player("cara")],
        },
        {
          type: "OverridePrizeRecipients",
          recipients: [
            { rank: 1, playerId: "alice" },
            { rank: 2, playerId: "bob" },
            { rank: 3, playerId: "cara" },
          ],
        }
      )
    ).toEqual({
      ok: false,
      reason: "Prize recipients can only be overridden during Reveal",
    });
  });

  it("rejects OverridePrizeRecipients when ranks or Players are invalid", () => {
    expect(
      applyRevealResultsCommand(
        {
          game: game(),
          players: [player("alice"), player("bob"), player("cara")],
        },
        {
          type: "OverridePrizeRecipients",
          recipients: [
            { rank: 1, playerId: "alice" },
            { rank: 2, playerId: "alice" },
            { rank: 3, playerId: "missing" },
          ],
        }
      )
    ).toEqual({
      ok: false,
      reason: "Prize recipients must name distinct existing Players for ranks 1–3",
    });
  });

  it("shows Results with default Score-rank Prize recipients when none were overridden", () => {
    const players = [player("alice", 10), player("bob", 40), player("cara", 25)];
    const result = applyRevealResultsCommand({ game: game(), players }, { type: "ShowResults" });

    expect(result).toEqual({
      ok: true,
      game: game({
        phase: "Results",
        prizeRecipients: [
          { rank: 1, playerId: "bob" },
          { rank: 2, playerId: "cara" },
          { rank: 3, playerId: "alice" },
        ],
      }),
      players,
    });
  });

  it("shows Results keeping Host Prize recipient overrides", () => {
    const players = [player("alice", 10), player("bob", 40), player("cara", 25)];
    const overridden = game({
      prizeRecipients: [
        { rank: 1, playerId: "cara" },
        { rank: 2, playerId: "alice" },
        { rank: 3, playerId: "bob" },
      ],
    });

    expect(applyRevealResultsCommand({ game: overridden, players }, { type: "ShowResults" })).toEqual({
      ok: true,
      game: {
        ...overridden,
        phase: "Results",
      },
      players,
    });
  });

  it("shows Results freezing inline recipient overrides in one command", () => {
    const players = [player("alice", 10), player("bob", 40), player("cara", 25)];
    const result = applyRevealResultsCommand(
      { game: game(), players },
      {
        type: "ShowResults",
        recipients: [
          { rank: 1, playerId: "cara" },
          { rank: 2, playerId: "alice" },
          { rank: 3, playerId: "bob" },
        ],
      }
    );

    expect(result).toEqual({
      ok: true,
      game: game({
        phase: "Results",
        prizeRecipients: [
          { rank: 1, playerId: "cara" },
          { rank: 2, playerId: "alice" },
          { rank: 3, playerId: "bob" },
        ],
      }),
      players,
    });
  });

  it("rejects ShowResults outside Reveal", () => {
    expect(
      applyRevealResultsCommand(
        {
          game: game({ phase: "InProgress" }),
          players: [player("alice"), player("bob"), player("cara")],
        },
        { type: "ShowResults" }
      )
    ).toEqual({
      ok: false,
      reason: "Results can only be shown from Reveal",
    });
  });
});

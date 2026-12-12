import { describe, expect, it } from "vitest";
import { applyHostLiveCommand } from "./applyHostLiveCommand";
import { applyRevealResultsCommand } from "./applyRevealResultsCommand";
import { areMissionHoldersVisible } from "./missionHolderVisibility";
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
    phase: "InProgress",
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

describe("areMissionHoldersVisible", () => {
  it("hides holders before Reveal and exposes them from Reveal onward", () => {
    expect(areMissionHoldersVisible("Setup")).toBe(false);
    expect(areMissionHoldersVisible("Lobby")).toBe(false);
    expect(areMissionHoldersVisible("InProgress")).toBe(false);
    expect(areMissionHoldersVisible("Reveal")).toBe(true);
    expect(areMissionHoldersVisible("Results")).toBe(true);
    expect(areMissionHoldersVisible("Archived")).toBe(true);
    expect(areMissionHoldersVisible("Cancelled")).toBe(false);
  });

  it("covers the EndInProgress → Reveal → Results visibility transition", () => {
    const ended = applyHostLiveCommand(
      {
        game: game(),
        players: [player("alice", 10), player("bob", 20), player("cara", 5)],
        submissions: [],
        accusations: [],
      },
      { type: "EndInProgress", bulkDismissPending: false }
    );
    expect(ended.ok).toBe(true);
    if (!ended.ok) {
      return;
    }
    expect(areMissionHoldersVisible(ended.game.phase)).toBe(true);

    const results = applyRevealResultsCommand({ game: ended.game, players: ended.players }, { type: "ShowResults" });
    expect(results.ok).toBe(true);
    if (!results.ok) {
      return;
    }
    expect(areMissionHoldersVisible(results.game.phase)).toBe(true);
  });
});

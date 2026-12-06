import type { GamePhase } from "./types";

/** Holder mappings stay secret until Reveal; stay public through Results and Archived. */
export function areMissionHoldersVisible(phase: GamePhase): boolean {
  return phase === "Reveal" || phase === "Results" || phase === "Archived";
}

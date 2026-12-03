import type { GamePhase } from "./types";

/** Holder mappings stay secret until Reveal; stay public through Results. */
export function areMissionHoldersVisible(phase: GamePhase): boolean {
  return phase === "Reveal" || phase === "Results";
}

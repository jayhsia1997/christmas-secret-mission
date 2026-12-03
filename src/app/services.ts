import { createContext, use } from "react";
import type { Game, Player } from "../domain/game/types";

export type Unsubscribe = () => void;

/** Auth + data operations behind the Player join/Lobby flow. */
export type PlayerJoinGateway = {
  /** Reuse this device's anonymous identity, or create one. */
  ensureUser(): Promise<string>;
  /** Drop this device's identity and create a fresh one (new Player seat). */
  switchUser(): Promise<string>;
  lookupGameByCode(gameCode: string): Promise<{ gameId: string } | null>;
  getOpenGame(gameId: string): Promise<Game | null>;
  findSeatForUid(gameId: string, uid: string): Promise<Player | null>;
  joinOrClaimPlayer(game: Game, input: { uid: string; nickname: string; avatarId: string }): Promise<Player>;
  subscribeGame(gameId: string, onGame: (game: Game | null) => void): Unsubscribe;
  subscribePlayers(gameId: string, onPlayers: (players: Player[]) => void): Unsubscribe;
};

/**
 * Outer data/auth boundary of the Web App. Production wires Firebase; the fixture
 * preview (`vite --mode fixture`) wires reproducible in-memory data instead.
 */
export type AppServices = {
  /** Null when Firebase is not configured. */
  playerJoin: PlayerJoinGateway | null;
};

export const AppServicesContext = createContext<AppServices | null>(null);

export function useAppServices(): AppServices {
  const services = use(AppServicesContext);
  if (!services) {
    throw new Error("AppServicesContext is not provided");
  }
  return services;
}

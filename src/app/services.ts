import { createContext, use } from "react";
import type {
  Accusation,
  ActivityLogEntry,
  Game,
  GameMission,
  Player,
  Prize,
  PrizeRecipient,
  Submission,
} from "../domain/game/types";
import type { CatalogMission } from "../firebase/missions/mapMission";

export type Unsubscribe = () => void;

export type HostAuthState =
  { status: "loading" } | { status: "signedOut" } | { status: "signedIn"; uid: string } | { status: "unconfigured" };

/** Read-only retained record for a Host's Archived or Cancelled Game. */
export type HistoryGameDetail = {
  game: Game;
  players: Player[];
  missions: GameMission[];
  activityLog: ActivityLogEntry[];
};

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

/** Data + command operations behind the Player In Progress experience. */
export type PlayerPlayGateway = {
  subscribeCatalog(gameId: string, onCatalog: (missions: CatalogMission[]) => void): Unsubscribe;
  subscribePlayerMissions(gameId: string, playerId: string, onMissions: (missions: GameMission[]) => void): Unsubscribe;
  /** All holders' Missions for Reveal (and Host Results). */
  subscribeAllPlayerMissions(
    gameId: string,
    playerIds: string[],
    onMissions: (missions: GameMission[]) => void
  ): Unsubscribe;
  subscribeSubmissions(
    gameId: string,
    playerUid: string,
    onSubmissions: (submissions: Submission[]) => void
  ): Unsubscribe;
  createSubmission(game: Game, player: Player, mission: GameMission): Promise<Submission>;
  subscribeAccusations(
    gameId: string,
    playerUid: string,
    onAccusations: (accusations: Accusation[]) => void
  ): Unsubscribe;
  createAccusation(game: Game, accuser: Player, accused: Player, catalogMission: CatalogMission): Promise<Accusation>;
  confirmMissions(game: Game, player: Player): Promise<Player>;
  revokeConfirmMissions(game: Game, player: Player): Promise<Player>;
};

/** Auth + data + command operations behind the Host Live Dashboard. */
export type HostLiveGateway = {
  subscribeHostAuth(onAuth: (state: HostAuthState) => void): Unsubscribe;
  isEmailSignInLink(link?: string): boolean;
  readStoredEmailForSignIn(): string | null;
  sendEmailSignInLink(email: string): Promise<void>;
  completeEmailSignInLink(email: string, link?: string): Promise<void>;
  signOut(): Promise<void>;
  findGameForHost(hostUid: string): Promise<Game | null>;
  listHistoryGames(hostUid: string): Promise<Game[]>;
  getHistoryGameDetail(hostUid: string, gameId: string): Promise<HistoryGameDetail | null>;
  deleteHistoryGame(hostUid: string, gameId: string): Promise<void>;
  createGame(hostUid: string): Promise<Game>;
  /** Configure Accusation Rewards + Prizes and open Lobby in one Host command window. */
  saveSetupAndOpenLobby(
    game: Game,
    input: {
      successPoints: number;
      failurePoints: number;
      accusationLimit: number;
      prizes: Prize[];
    }
  ): Promise<Game>;
  assignMissions(game: Game): Promise<Game>;
  startInProgress(game: Game): Promise<Game>;
  /** Replace one Mission during Mission Check; clears Confirm Missions for that Player. */
  reassignMission(game: Game, playerId: string, missionId: string): Promise<void>;
  kickPlayer(game: Game, playerId: string): Promise<void>;
  reissuePlayer(game: Game, playerId: string): Promise<void>;
  subscribeGame(gameId: string, onGame: (game: Game | null) => void): Unsubscribe;
  subscribePlayers(gameId: string, onPlayers: (players: Player[]) => void): Unsubscribe;
  subscribeCatalog(gameId: string, onCatalog: (missions: CatalogMission[]) => void): Unsubscribe;
  /** All holders' Missions for Mission Check, In Progress (Host), Reveal / Results. */
  subscribeAllPlayerMissions(
    gameId: string,
    playerIds: string[],
    onMissions: (missions: GameMission[]) => void
  ): Unsubscribe;
  subscribeSubmissions(gameId: string, onSubmissions: (submissions: Submission[]) => void): Unsubscribe;
  subscribeAccusations(gameId: string, onAccusations: (accusations: Accusation[]) => void): Unsubscribe;
  subscribeActivityLog(gameId: string, onEntries: (entries: ActivityLogEntry[]) => void): Unsubscribe;
  approveSubmission(game: Game, submissionId: string): Promise<void>;
  rejectSubmission(game: Game, submissionId: string): Promise<void>;
  pauseGame(game: Game): Promise<Game>;
  resumeGame(game: Game): Promise<Game>;
  adjustScore(game: Game, playerId: string, delta: number): Promise<void>;
  endInProgress(game: Game, bulkDismissPending: boolean): Promise<Game>;
  showResults(game: Game, recipients?: PrizeRecipient[]): Promise<Game>;
  archiveGame(game: Game): Promise<Game>;
  cancelGame(game: Game): Promise<Game>;
};

/**
 * Outer data/auth boundary of the Web App. Production wires Firebase; the fixture
 * preview (`vite --mode fixture`) wires reproducible in-memory data instead.
 */
export type AppServices = {
  /** Null when Firebase is not configured. */
  playerJoin: PlayerJoinGateway | null;
  /** Null when Firebase is not configured. */
  playerPlay: PlayerPlayGateway | null;
  /** Null when Firebase is not configured. */
  hostLive: HostLiveGateway | null;
};

export const AppServicesContext = createContext<AppServices | null>(null);

export function useAppServices(): AppServices {
  const services = use(AppServicesContext);
  if (!services) {
    throw new Error("AppServicesContext is not provided");
  }
  return services;
}

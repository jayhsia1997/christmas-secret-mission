import { onAuthStateChanged, signOut } from "firebase/auth";
import type { HostLiveGateway } from "../../app/services";
import { subscribeAccusations } from "../accusations/repository";
import { subscribeActivityLog } from "../activityLog/repository";
import {
  completeHostEmailLinkSignIn,
  isHostEmailSignInLink,
  readEmailForSignIn,
  sendHostEmailLink,
} from "../auth/emailLink";
import type { FirebaseClients } from "../client";
import {
  adjustHostPlayerScore,
  archiveHostGame,
  cancelHostGame,
  configureHostAccusationRewards,
  configureHostPrizes,
  createHostGame,
  deleteHostHistoryGame,
  endHostInProgress,
  findGameForHost,
  getHostHistoryGameDetail,
  listHostHistoryGames,
  openHostLobby,
  pauseHostGame,
  resumeHostGame,
  showHostResults,
  assignHostMissions,
  startHostInProgress,
  subscribeHostGame,
} from "../games/repository";
import type { CatalogMission, PlayerMissionDocument } from "../missions/mapMission";
import { mergeAllPlayerMissions, subscribeAllPlayerMissionItems, subscribeCatalog } from "../missions/repository";
import { kickPlayer, reissuePlayerAccess, subscribePlayers } from "../players/repository";
import { approveHostSubmission, rejectHostSubmission, subscribeSubmissions } from "../submissions/repository";

export function createFirebaseHostLiveGateway({ auth, db }: FirebaseClients): HostLiveGateway {
  return {
    subscribeHostAuth: (onAuth) =>
      onAuthStateChanged(auth, (user) => {
        onAuth(user ? { status: "signedIn", uid: user.uid } : { status: "signedOut" });
      }),
    isEmailSignInLink: (link) => isHostEmailSignInLink(auth, link),
    readStoredEmailForSignIn: () => readEmailForSignIn(),
    sendEmailSignInLink: (email) => sendHostEmailLink(auth, email),
    completeEmailSignInLink: (email, link) => completeHostEmailLinkSignIn(auth, email, link),
    signOut: () => signOut(auth),
    findGameForHost: (hostUid) => findGameForHost(db, hostUid),
    listHistoryGames: (hostUid) => listHostHistoryGames(db, hostUid),
    getHistoryGameDetail: (hostUid, gameId) => getHostHistoryGameDetail(db, hostUid, gameId),
    deleteHistoryGame: (hostUid, gameId) => deleteHostHistoryGame(db, hostUid, gameId),
    createGame: (hostUid) => createHostGame(db, { hostUid }),
    saveSetupAndOpenLobby: async (game, input) => {
      const withRewards = await configureHostAccusationRewards(db, game, {
        successPoints: input.successPoints,
        failurePoints: input.failurePoints,
        accusationLimit: input.accusationLimit,
      });
      const withPrizes = await configureHostPrizes(db, withRewards, input.prizes);
      return openHostLobby(db, withPrizes);
    },
    assignMissions: async (game) => {
      const result = await assignHostMissions(db, game);
      return result.game;
    },
    startInProgress: async (game) => startHostInProgress(db, game),
    kickPlayer: async (game, playerId) => {
      await kickPlayer(db, game, playerId);
    },
    reissuePlayer: async (game, playerId) => {
      await reissuePlayerAccess(db, game, playerId);
    },
    subscribeGame: (gameId, onGame) => subscribeHostGame(db, gameId, onGame),
    subscribePlayers: (gameId, onPlayers) => subscribePlayers(db, gameId, onPlayers),
    subscribeCatalog: (gameId, onCatalog) => subscribeCatalog(db, gameId, onCatalog),
    subscribeAllPlayerMissions: (gameId, playerIds, onMissions) => {
      let latestCatalog: CatalogMission[] = [];
      let latestItemsByPlayer: Record<string, Array<{ id: string; data: PlayerMissionDocument }>> = {};

      const emit = () => {
        onMissions(mergeAllPlayerMissions(latestCatalog, latestItemsByPlayer));
      };

      const unsubCatalog = subscribeCatalog(db, gameId, (catalog) => {
        latestCatalog = catalog;
        emit();
      });
      const unsubItems = subscribeAllPlayerMissionItems(db, gameId, playerIds, (itemsByPlayer) => {
        latestItemsByPlayer = itemsByPlayer;
        emit();
      });

      return () => {
        unsubCatalog();
        unsubItems();
      };
    },
    subscribeSubmissions: (gameId, onSubmissions) => subscribeSubmissions(db, gameId, onSubmissions),
    subscribeAccusations: (gameId, onAccusations) => subscribeAccusations(db, gameId, onAccusations),
    subscribeActivityLog: (gameId, onEntries) => subscribeActivityLog(db, gameId, onEntries),
    approveSubmission: async (game, submissionId) => {
      await approveHostSubmission(db, game, submissionId);
    },
    rejectSubmission: async (game, submissionId) => {
      await rejectHostSubmission(db, game, submissionId);
    },
    pauseGame: (game) => pauseHostGame(db, game),
    resumeGame: (game) => resumeHostGame(db, game),
    adjustScore: async (game, playerId, delta) => {
      await adjustHostPlayerScore(db, game, { playerId, delta });
    },
    endInProgress: async (game, bulkDismissPending) => {
      const result = await endHostInProgress(db, game, { bulkDismissPending });
      return result.game;
    },
    showResults: (game, recipients) => showHostResults(db, game, recipients),
    archiveGame: (game) => archiveHostGame(db, game),
    cancelGame: (game) => cancelHostGame(db, game),
  };
}

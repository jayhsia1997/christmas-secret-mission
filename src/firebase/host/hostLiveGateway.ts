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
  endHostInProgress,
  findGameForHost,
  pauseHostGame,
  resumeHostGame,
  subscribeHostGame,
} from "../games/repository";
import { subscribeCatalog } from "../missions/repository";
import { subscribePlayers } from "../players/repository";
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
    subscribeGame: (gameId, onGame) => subscribeHostGame(db, gameId, onGame),
    subscribePlayers: (gameId, onPlayers) => subscribePlayers(db, gameId, onPlayers),
    subscribeCatalog: (gameId, onCatalog) => subscribeCatalog(db, gameId, onCatalog),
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
  };
}

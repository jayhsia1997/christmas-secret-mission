import type { PlayerJoinGateway } from "../../app/services";
import { ensureAnonymousUser, switchAnonymousUser } from "../auth/anonymous";
import type { FirebaseClients } from "../client";
import {
  findSeatForUid,
  getOpenGame,
  joinOrClaimPlayer,
  lookupGameByCode,
  subscribeJoinableGame,
  subscribePlayers,
} from "./repository";

export function createFirebasePlayerJoinGateway({ auth, db }: FirebaseClients): PlayerJoinGateway {
  return {
    ensureUser: async () => (await ensureAnonymousUser(auth)).uid,
    switchUser: async () => (await switchAnonymousUser(auth)).uid,
    lookupGameByCode: (gameCode) => lookupGameByCode(db, gameCode),
    getOpenGame: (gameId) => getOpenGame(db, gameId),
    findSeatForUid: (gameId, uid) => findSeatForUid(db, gameId, uid),
    joinOrClaimPlayer: (game, input) => joinOrClaimPlayer(db, game, input),
    subscribeGame: (gameId, onGame) => subscribeJoinableGame(db, gameId, onGame),
    subscribePlayers: (gameId, onPlayers) => subscribePlayers(db, gameId, onPlayers),
  };
}

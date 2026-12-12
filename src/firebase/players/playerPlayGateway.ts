import type { PlayerPlayGateway } from "../../app/services";
import { createPlayerAccusation, subscribeAccusations } from "../accusations/repository";
import type { FirebaseClients } from "../client";
import {
  mergeAllPlayerMissions,
  mergePlayerMissions,
  subscribeAllPlayerMissionItems,
  subscribeCatalog,
  subscribePlayerMissionItems,
} from "../missions/repository";
import { createPlayerSubmission, subscribeSubmissions } from "../submissions/repository";
import { confirmPlayerMissions, revokePlayerConfirmMissions } from "./repository";

export function createFirebasePlayerPlayGateway({ db }: FirebaseClients): PlayerPlayGateway {
  return {
    subscribeCatalog: (gameId, onCatalog) => subscribeCatalog(db, gameId, onCatalog),
    subscribePlayerMissions: (gameId, playerId, onMissions) => {
      // Holder docs carry Mission text, so Players can read their own deal in Mission Check
      // without listing the Catalog (rules keep Catalog Player-hidden until In Progress).
      return subscribePlayerMissionItems(db, gameId, playerId, (items) => {
        onMissions(mergePlayerMissions([], items, playerId));
      });
    },
    subscribeAllPlayerMissions: (gameId, playerIds, onMissions) => {
      return subscribeAllPlayerMissionItems(db, gameId, playerIds, (itemsByPlayer) => {
        onMissions(mergeAllPlayerMissions([], itemsByPlayer));
      });
    },
    subscribeSubmissions: (gameId, playerUid, onSubmissions) =>
      subscribeSubmissions(db, gameId, onSubmissions, playerUid),
    createSubmission: (game, player, mission) => createPlayerSubmission(db, game, { player, mission }),
    subscribeAccusations: (gameId, playerUid, onAccusations) =>
      subscribeAccusations(db, gameId, onAccusations, playerUid),
    createAccusation: (game, accuser, accused, catalogMission) =>
      createPlayerAccusation(db, game, { accuser, accused, catalogMission }),
    confirmMissions: (game, player) => confirmPlayerMissions(db, game, player),
    revokeConfirmMissions: (game, player) => revokePlayerConfirmMissions(db, game, player),
  };
}

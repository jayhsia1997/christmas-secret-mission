import type { PlayerPlayGateway } from "../../app/services";
import { createPlayerAccusation, subscribeAccusations } from "../accusations/repository";
import type { FirebaseClients } from "../client";
import type { CatalogMission, PlayerMissionDocument } from "../missions/mapMission";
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
      let latestCatalog: CatalogMission[] = [];
      let latestItems: Array<{ id: string; data: PlayerMissionDocument }> = [];

      const emit = () => {
        onMissions(mergePlayerMissions(latestCatalog, latestItems, playerId));
      };

      const unsubCatalog = subscribeCatalog(db, gameId, (catalog) => {
        latestCatalog = catalog;
        emit();
      });
      const unsubItems = subscribePlayerMissionItems(db, gameId, playerId, (items) => {
        latestItems = items;
        emit();
      });

      return () => {
        unsubCatalog();
        unsubItems();
      };
    },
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

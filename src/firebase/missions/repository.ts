import { collection, getDocs, onSnapshot, type Firestore, type Unsubscribe } from "firebase/firestore";
import type { GameMission } from "../../domain/game/types";
import {
  fromCatalogAndPlayerMission,
  fromCatalogDocument,
  fromPlayerMissionDocument,
  type CatalogDocument,
  type CatalogMission,
  type PlayerMissionDocument,
} from "./mapMission";

function catalogCollection(db: Firestore, gameId: string) {
  return collection(db, "games", gameId, "catalog");
}

function playerMissionItems(db: Firestore, gameId: string, playerId: string) {
  return collection(db, "games", gameId, "playerMissions", playerId, "items");
}

export function subscribeCatalog(
  db: Firestore,
  gameId: string,
  onCatalog: (missions: CatalogMission[]) => void
): Unsubscribe {
  return onSnapshot(catalogCollection(db, gameId), (snapshot) => {
    onCatalog(snapshot.docs.map((item) => fromCatalogDocument(item.id, item.data() as CatalogDocument)));
  });
}

export function subscribePlayerMissionItems(
  db: Firestore,
  gameId: string,
  playerId: string,
  onItems: (items: Array<{ id: string; data: PlayerMissionDocument }>) => void
): Unsubscribe {
  return onSnapshot(playerMissionItems(db, gameId, playerId), (snapshot) => {
    onItems(
      snapshot.docs.map((item) => ({
        id: item.id,
        data: item.data() as PlayerMissionDocument,
      }))
    );
  });
}

export function mergePlayerMissions(
  catalog: CatalogMission[],
  items: Array<{ id: string; data: PlayerMissionDocument }>,
  playerId: string
): GameMission[] {
  const catalogById = new Map(catalog.map((mission) => [mission.id, mission]));
  const missions: GameMission[] = [];

  for (const item of items) {
    const fromHolder = fromPlayerMissionDocument(item.id, playerId, item.data);
    if (fromHolder) {
      missions.push(fromHolder);
      continue;
    }

    // Legacy holder docs stored only `voided`; fall back to Catalog text when readable.
    const catalogMission = catalogById.get(item.id);
    if (!catalogMission) {
      continue;
    }
    missions.push(fromCatalogAndPlayerMission(item.id, playerId, catalogMission, item.data));
  }

  return missions;
}

/** Subscribe to every Player's holder Missions (Reveal / Results). */
export function subscribeAllPlayerMissionItems(
  db: Firestore,
  gameId: string,
  playerIds: string[],
  onItemsByPlayer: (itemsByPlayer: Record<string, Array<{ id: string; data: PlayerMissionDocument }>>) => void
): Unsubscribe {
  if (playerIds.length === 0) {
    onItemsByPlayer({});
    return () => {};
  }

  const itemsByPlayer: Record<string, Array<{ id: string; data: PlayerMissionDocument }>> = {};
  const unsubscribes = playerIds.map((playerId) =>
    subscribePlayerMissionItems(db, gameId, playerId, (items) => {
      itemsByPlayer[playerId] = items;
      onItemsByPlayer({ ...itemsByPlayer });
    })
  );

  return () => {
    for (const unsubscribe of unsubscribes) {
      unsubscribe();
    }
  };
}

export function mergeAllPlayerMissions(
  catalog: CatalogMission[],
  itemsByPlayer: Record<string, Array<{ id: string; data: PlayerMissionDocument }>>
): GameMission[] {
  const missions: GameMission[] = [];
  for (const [playerId, items] of Object.entries(itemsByPlayer)) {
    missions.push(...mergePlayerMissions(catalog, items, playerId));
  }
  return missions;
}

export async function listCatalog(db: Firestore, gameId: string): Promise<CatalogMission[]> {
  const snapshot = await getDocs(catalogCollection(db, gameId));
  return snapshot.docs.map((item) => fromCatalogDocument(item.id, item.data() as CatalogDocument));
}

export async function listAllPlayerMissions(
  db: Firestore,
  gameId: string,
  playerIds: string[]
): Promise<GameMission[]> {
  if (playerIds.length === 0) {
    return [];
  }
  const [catalog, itemLists] = await Promise.all([
    listCatalog(db, gameId),
    Promise.all(
      playerIds.map(async (playerId) => {
        const snapshot = await getDocs(playerMissionItems(db, gameId, playerId));
        return [
          playerId,
          snapshot.docs.map((item) => ({
            id: item.id,
            data: item.data() as PlayerMissionDocument,
          })),
        ] as const;
      })
    ),
  ]);
  const itemsByPlayer: Record<string, Array<{ id: string; data: PlayerMissionDocument }>> = Object.fromEntries(
    itemLists
  );
  return mergeAllPlayerMissions(catalog, itemsByPlayer);
}

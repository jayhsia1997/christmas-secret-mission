import {
  collection,
  doc,
  onSnapshot,
  query,
  runTransaction,
  where,
  type Firestore,
  type Unsubscribe,
} from "firebase/firestore";
import { applyAccusationCommand } from "../../domain/game/applyAccusationCommand";
import type { Accusation, Game, GameMission, Player } from "../../domain/game/types";
import { appendActivityLogAction } from "../activityLog/repository";
import { fromGameDocument, type GameDocument } from "../games/mapGame";
import { fromCatalogDocument, type CatalogDocument, type CatalogMission } from "../missions/mapMission";
import { fromPlayerDocument, type PlayerDocument } from "../players/mapPlayer";
import { fromAccusationDocument, toAccusationDocument, type AccusationDocument } from "./mapAccusation";

function gameRef(db: Firestore, gameId: string) {
  return doc(db, "games", gameId);
}

function playerRef(db: Firestore, gameId: string, playerId: string) {
  return doc(db, "games", gameId, "players", playerId);
}

function accusationsCollection(db: Firestore, gameId: string) {
  return collection(db, "games", gameId, "accusations");
}

function accusationRef(db: Firestore, gameId: string, accusationId: string) {
  return doc(db, "games", gameId, "accusations", accusationId);
}

function catalogRef(db: Firestore, gameId: string, missionId: string) {
  return doc(db, "games", gameId, "catalog", missionId);
}

function playerMissionRef(db: Firestore, gameId: string, playerId: string, missionId: string) {
  return doc(db, "games", gameId, "playerMissions", playerId, "items", missionId);
}

export function accusationSlotId(accuserPlayerId: string, slot: number): string {
  return `${accuserPlayerId}__${slot}`;
}

export function subscribeAccusations(
  db: Firestore,
  gameId: string,
  onAccusations: (accusations: Accusation[]) => void,
  playerUid?: string
): Unsubscribe {
  const source = playerUid
    ? query(accusationsCollection(db, gameId), where("uid", "==", playerUid))
    : accusationsCollection(db, gameId);

  return onSnapshot(source, (snapshot) => {
    onAccusations(snapshot.docs.map((item) => fromAccusationDocument(item.id, item.data() as AccusationDocument)));
  });
}

function catalogAsMission(catalog: CatalogMission): GameMission {
  return {
    id: catalog.id,
    bankId: catalog.bankId,
    difficulty: catalog.difficulty,
    points: catalog.points,
    descriptionEn: catalog.descriptionEn,
    descriptionZh: catalog.descriptionZh,
    holderPlayerId: "",
    // Catalog.closed covers pending/approved Submissions and voided without exposing holders.
    voided: catalog.closed,
  };
}

/**
 * Creates then auto-resolves an Accusation without reading holder maps.
 * Tries success writes first (rules verify the catch); on denial, applies failure.
 */
export async function createPlayerAccusation(
  db: Firestore,
  game: Game,
  input: {
    accuser: Player;
    accused: Player;
    catalogMission: CatalogMission;
  }
): Promise<Accusation> {
  const uid = input.accuser.uid?.trim();
  if (!uid) {
    throw new Error("Player seat is not bound to a device");
  }

  const pending = await runTransaction(db, async (tx) => {
    const gameSnap = await tx.get(gameRef(db, game.id));
    if (!gameSnap.exists()) {
      throw new Error("Game does not exist");
    }
    const liveGame = fromGameDocument(gameSnap.id, gameSnap.data() as GameDocument);

    const accuserSnap = await tx.get(playerRef(db, game.id, input.accuser.id));
    const accusedSnap = await tx.get(playerRef(db, game.id, input.accused.id));
    if (!accuserSnap.exists() || !accusedSnap.exists()) {
      throw new Error("Player does not exist");
    }
    const liveAccuser = fromPlayerDocument(accuserSnap.id, accuserSnap.data() as PlayerDocument);
    const liveAccused = fromPlayerDocument(accusedSnap.id, accusedSnap.data() as PlayerDocument);

    const catalogSnap = await tx.get(catalogRef(db, game.id, input.catalogMission.id));
    if (!catalogSnap.exists()) {
      throw new Error("Mission is not in the Catalog");
    }
    const catalogMission = fromCatalogDocument(catalogSnap.id, catalogSnap.data() as CatalogDocument);

    const slotSnaps = await Promise.all(
      Array.from({ length: liveGame.accusationLimit }, (_, slot) =>
        tx.get(accusationRef(db, game.id, accusationSlotId(input.accuser.id, slot)))
      )
    );
    const knownAccusations = slotSnaps
      .filter((snap) => snap.exists())
      .map((snap) => fromAccusationDocument(snap.id, snap.data() as AccusationDocument));
    const freeSlot = slotSnaps.findIndex((snap) => !snap.exists());
    if (freeSlot < 0) {
      throw new Error(`Each Player may make at most ${liveGame.accusationLimit} Accusations per Game`);
    }
    const accusationId = accusationSlotId(input.accuser.id, freeSlot);

    const result = applyAccusationCommand(
      {
        game: liveGame,
        players: [liveAccuser, liveAccused],
        missions: [catalogAsMission(catalogMission)],
        submissions: [],
        accusations: knownAccusations,
      },
      {
        type: "CreateAccusation",
        accusationId,
        accuserPlayerId: input.accuser.id,
        accusedPlayerId: input.accused.id,
        missionId: catalogMission.id,
      }
    );
    if (!result.ok) {
      throw new Error(result.reason);
    }

    const created = result.accusations.find((accusation) => accusation.id === accusationId);
    if (!created) {
      throw new Error("Created Accusation missing");
    }

    tx.set(accusationRef(db, game.id, created.id), toAccusationDocument(created, uid));
    return created;
  });

  try {
    return await finalizeSuccessfulAccusation(db, game, pending);
  } catch (error) {
    if (!isAccusationCatchRejectedError(error)) {
      throw error;
    }
    return await finalizeFailedAccusation(db, game, pending);
  }
}

function isAccusationCatchRejectedError(error: unknown): boolean {
  if (typeof error !== "object" || error === null || !("code" in error)) {
    return false;
  }
  const code = (error as { code?: unknown }).code;
  return code === "permission-denied" || code === "not-found";
}

async function finalizeSuccessfulAccusation(db: Firestore, game: Game, pending: Accusation): Promise<Accusation> {
  return runTransaction(db, async (tx) => {
    const gameSnap = await tx.get(gameRef(db, game.id));
    if (!gameSnap.exists()) {
      throw new Error("Game does not exist");
    }
    const liveGame = fromGameDocument(gameSnap.id, gameSnap.data() as GameDocument);
    const accusationSnap = await tx.get(accusationRef(db, game.id, pending.id));
    if (!accusationSnap.exists()) {
      throw new Error("Accusation does not exist");
    }
    const existing = fromAccusationDocument(accusationSnap.id, accusationSnap.data() as AccusationDocument);
    const accuserSnap = await tx.get(playerRef(db, game.id, existing.accuserPlayerId));
    if (!accuserSnap.exists()) {
      throw new Error("Accuser does not exist");
    }
    const liveAccuser = fromPlayerDocument(accuserSnap.id, accuserSnap.data() as PlayerDocument);
    const catalogSnap = await tx.get(catalogRef(db, game.id, existing.missionId));

    // Do not read the holder map. Assume a correct catch; rules reject if wrong.
    const assumedHeld: GameMission = {
      id: existing.missionId,
      bankId: existing.missionId,
      difficulty: "Easy",
      points: 0,
      descriptionEn: "",
      descriptionZh: "",
      holderPlayerId: existing.accusedPlayerId,
      voided: false,
    };

    const result = applyAccusationCommand(
      {
        game: liveGame,
        players: [liveAccuser],
        missions: [assumedHeld],
        submissions: [],
        accusations: [existing],
      },
      { type: "UpholdAccusation", accusationId: pending.id }
    );
    if (!result.ok) {
      throw new Error(result.reason);
    }

    const upheld = result.accusations.find((accusation) => accusation.id === pending.id);
    const scored = result.players.find((player) => player.id === existing.accuserPlayerId);
    if (!upheld || !scored) {
      throw new Error("Upheld Accusation missing");
    }

    tx.update(accusationRef(db, game.id, pending.id), {
      status: upheld.status,
    });
    tx.update(playerRef(db, game.id, scored.id), {
      score: liveAccuser.score + liveGame.accusationSuccessPoints,
    });
    tx.update(playerMissionRef(db, game.id, existing.accusedPlayerId, existing.missionId), { voided: true });
    if (catalogSnap.exists() && (catalogSnap.data() as CatalogDocument).closed !== true) {
      tx.update(catalogRef(db, game.id, existing.missionId), { closed: true });
    }
    appendActivityLogAction(tx, db, game.id, {
      type: "UpholdAccusation",
      accusationId: upheld.id,
      accuserPlayerId: upheld.accuserPlayerId,
      accusedPlayerId: upheld.accusedPlayerId,
      missionId: upheld.missionId,
      scoreDelta: liveGame.accusationSuccessPoints,
    });
    return upheld;
  });
}

async function finalizeFailedAccusation(db: Firestore, game: Game, pending: Accusation): Promise<Accusation> {
  return runTransaction(db, async (tx) => {
    const gameSnap = await tx.get(gameRef(db, game.id));
    if (!gameSnap.exists()) {
      throw new Error("Game does not exist");
    }
    const liveGame = fromGameDocument(gameSnap.id, gameSnap.data() as GameDocument);
    const accusationSnap = await tx.get(accusationRef(db, game.id, pending.id));
    if (!accusationSnap.exists()) {
      throw new Error("Accusation does not exist");
    }
    const existing = fromAccusationDocument(accusationSnap.id, accusationSnap.data() as AccusationDocument);
    if (existing.status !== "pending") {
      return existing;
    }

    const accuserSnap = await tx.get(playerRef(db, game.id, existing.accuserPlayerId));
    if (!accuserSnap.exists()) {
      throw new Error("Accuser does not exist");
    }
    const liveAccuser = fromPlayerDocument(accuserSnap.id, accuserSnap.data() as PlayerDocument);

    const result = applyAccusationCommand(
      {
        game: liveGame,
        players: [liveAccuser],
        missions: [
          catalogAsMission({
            id: existing.missionId,
            bankId: existing.missionId,
            difficulty: "Easy",
            points: 0,
            descriptionEn: "",
            descriptionZh: "",
            closed: false,
          }),
        ],
        submissions: [],
        accusations: [existing],
      },
      { type: "DismissAccusation", accusationId: pending.id }
    );
    if (!result.ok) {
      throw new Error(result.reason);
    }

    const dismissed = result.accusations.find((accusation) => accusation.id === pending.id);
    const scored = result.players.find((player) => player.id === existing.accuserPlayerId);
    if (!dismissed || !scored) {
      throw new Error("Dismissed Accusation missing");
    }

    tx.update(accusationRef(db, game.id, pending.id), {
      status: dismissed.status,
    });
    tx.update(playerRef(db, game.id, scored.id), {
      score: liveAccuser.score - liveGame.accusationFailurePoints,
    });
    appendActivityLogAction(tx, db, game.id, {
      type: "DismissAccusation",
      accusationId: dismissed.id,
      accuserPlayerId: dismissed.accuserPlayerId,
      accusedPlayerId: dismissed.accusedPlayerId,
      missionId: dismissed.missionId,
      scoreDelta: -liveGame.accusationFailurePoints,
    });
    return dismissed;
  });
}

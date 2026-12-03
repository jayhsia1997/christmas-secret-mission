import {
  collection,
  doc,
  onSnapshot,
  query,
  runTransaction,
  where,
  type Firestore,
  type Unsubscribe,
} from 'firebase/firestore'
import {
  applyAccusationCommand,
  MAX_ACCUSATIONS_PER_PLAYER,
} from '../../domain/game/applyAccusationCommand'
import type { Accusation, Game, GameMission, Player } from '../../domain/game/types'
import type { CatalogMission } from '../missions/mapMission'
import { fromGameDocument, type GameDocument } from '../games/mapGame'
import {
  fromCatalogAndPlayerMission,
  type CatalogDocument,
  type PlayerMissionDocument,
} from '../missions/mapMission'
import { fromPlayerDocument, type PlayerDocument } from '../players/mapPlayer'
import {
  fromAccusationDocument,
  toAccusationDocument,
  type AccusationDocument,
} from './mapAccusation'

function gameRef(db: Firestore, gameId: string) {
  return doc(db, 'games', gameId)
}

function playerRef(db: Firestore, gameId: string, playerId: string) {
  return doc(db, 'games', gameId, 'players', playerId)
}

function accusationsCollection(db: Firestore, gameId: string) {
  return collection(db, 'games', gameId, 'accusations')
}

function accusationRef(db: Firestore, gameId: string, accusationId: string) {
  return doc(db, 'games', gameId, 'accusations', accusationId)
}

function catalogRef(db: Firestore, gameId: string, missionId: string) {
  return doc(db, 'games', gameId, 'catalog', missionId)
}

function playerMissionRef(
  db: Firestore,
  gameId: string,
  playerId: string,
  missionId: string,
) {
  return doc(db, 'games', gameId, 'playerMissions', playerId, 'items', missionId)
}

export function accusationSlotId(
  accuserPlayerId: string,
  slot: number,
): string {
  return `${accuserPlayerId}__${slot}`
}

export function subscribeAccusations(
  db: Firestore,
  gameId: string,
  onAccusations: (accusations: Accusation[]) => void,
  playerUid?: string,
): Unsubscribe {
  const source = playerUid
    ? query(accusationsCollection(db, gameId), where('uid', '==', playerUid))
    : accusationsCollection(db, gameId)

  return onSnapshot(source, (snapshot) => {
    onAccusations(
      snapshot.docs.map((item) =>
        fromAccusationDocument(item.id, item.data() as AccusationDocument),
      ),
    )
  })
}

function catalogAsMission(catalog: CatalogMission): GameMission {
  return {
    id: catalog.id,
    bankId: catalog.bankId,
    difficulty: catalog.difficulty,
    points: catalog.points,
    descriptionEn: catalog.descriptionEn,
    descriptionZh: catalog.descriptionZh,
    holderPlayerId: '',
    voided: false,
  }
}

export async function createPlayerAccusation(
  db: Firestore,
  game: Game,
  input: {
    accuser: Player
    accused: Player
    catalogMission: CatalogMission
  },
): Promise<Accusation> {
  const uid = input.accuser.uid?.trim()
  if (!uid) {
    throw new Error('Player seat is not bound to a device')
  }

  return runTransaction(db, async (tx) => {
    const gameSnap = await tx.get(gameRef(db, game.id))
    if (!gameSnap.exists()) {
      throw new Error('Game does not exist')
    }
    const liveGame = fromGameDocument(
      gameSnap.id,
      gameSnap.data() as GameDocument,
    )

    const accuserSnap = await tx.get(playerRef(db, game.id, input.accuser.id))
    const accusedSnap = await tx.get(playerRef(db, game.id, input.accused.id))
    if (!accuserSnap.exists() || !accusedSnap.exists()) {
      throw new Error('Player does not exist')
    }
    const liveAccuser = fromPlayerDocument(
      accuserSnap.id,
      accuserSnap.data() as PlayerDocument,
    )
    const liveAccused = fromPlayerDocument(
      accusedSnap.id,
      accusedSnap.data() as PlayerDocument,
    )

    const catalogSnap = await tx.get(
      catalogRef(db, game.id, input.catalogMission.id),
    )
    if (!catalogSnap.exists()) {
      throw new Error('Mission is not in the Catalog')
    }
    const catalogData = catalogSnap.data() as CatalogDocument
    const catalogMission: CatalogMission = {
      id: catalogSnap.id,
      ...catalogData,
    }

    const slotSnaps = await Promise.all(
      Array.from({ length: MAX_ACCUSATIONS_PER_PLAYER }, (_, slot) =>
        tx.get(accusationRef(db, game.id, accusationSlotId(input.accuser.id, slot))),
      ),
    )
    const knownAccusations = slotSnaps
      .filter((snap) => snap.exists())
      .map((snap) =>
        fromAccusationDocument(snap.id, snap.data() as AccusationDocument),
      )
    const freeSlot = slotSnaps.findIndex((snap) => !snap.exists())
    if (freeSlot < 0) {
      throw new Error(
        `Each Player may make at most ${MAX_ACCUSATIONS_PER_PLAYER} Accusations per Game`,
      )
    }
    const accusationId = accusationSlotId(input.accuser.id, freeSlot)

    const result = applyAccusationCommand(
      {
        game: liveGame,
        players: [liveAccuser, liveAccused],
        missions: [catalogAsMission(catalogMission)],
        accusations: knownAccusations,
      },
      {
        type: 'CreateAccusation',
        accusationId,
        accuserPlayerId: input.accuser.id,
        accusedPlayerId: input.accused.id,
        missionId: catalogMission.id,
      },
    )
    if (!result.ok) {
      throw new Error(result.reason)
    }

    const created = result.accusations.find(
      (accusation) => accusation.id === accusationId,
    )
    if (!created) {
      throw new Error('Created Accusation missing')
    }

    tx.set(
      accusationRef(db, game.id, created.id),
      toAccusationDocument(created, uid),
    )
    return created
  })
}

export async function upholdHostAccusation(
  db: Firestore,
  game: Game,
  accusationId: string,
): Promise<{
  accusations: Accusation[]
  players: Player[]
  missions: GameMission[]
}> {
  return runTransaction(db, async (tx) => {
    const gameSnap = await tx.get(gameRef(db, game.id))
    if (!gameSnap.exists()) {
      throw new Error('Game does not exist')
    }
    const liveGame = fromGameDocument(
      gameSnap.id,
      gameSnap.data() as GameDocument,
    )
    const accusationSnap = await tx.get(
      accusationRef(db, game.id, accusationId),
    )
    if (!accusationSnap.exists()) {
      throw new Error('Accusation does not exist')
    }
    const existing = fromAccusationDocument(
      accusationSnap.id,
      accusationSnap.data() as AccusationDocument,
    )

    const accuserSnap = await tx.get(
      playerRef(db, game.id, existing.accuserPlayerId),
    )
    if (!accuserSnap.exists()) {
      throw new Error('Accuser does not exist')
    }
    const liveAccuser = fromPlayerDocument(
      accuserSnap.id,
      accuserSnap.data() as PlayerDocument,
    )

    const catalogSnap = await tx.get(
      catalogRef(db, game.id, existing.missionId),
    )
    const holderSnap = await tx.get(
      playerMissionRef(
        db,
        game.id,
        existing.accusedPlayerId,
        existing.missionId,
      ),
    )
    if (!catalogSnap.exists() || !holderSnap.exists()) {
      throw new Error('Accused Player does not hold this Mission')
    }
    const liveMission = fromCatalogAndPlayerMission(
      existing.missionId,
      existing.accusedPlayerId,
      catalogSnap.data() as CatalogDocument,
      holderSnap.data() as PlayerMissionDocument,
    )

    const result = applyAccusationCommand(
      {
        game: liveGame,
        players: [liveAccuser],
        missions: [liveMission],
        accusations: [existing],
      },
      { type: 'UpholdAccusation', accusationId },
    )
    if (!result.ok) {
      throw new Error(result.reason)
    }

    const upheld = result.accusations.find(
      (accusation) => accusation.id === accusationId,
    )
    const scored = result.players.find(
      (player) => player.id === existing.accuserPlayerId,
    )
    const voided = result.missions.find(
      (mission) => mission.id === existing.missionId,
    )
    if (!upheld || !scored || !voided) {
      throw new Error('Upheld Accusation missing')
    }

    tx.update(accusationRef(db, game.id, accusationId), {
      status: upheld.status,
    })
    tx.update(playerRef(db, game.id, scored.id), { score: scored.score })
    tx.update(
      playerMissionRef(
        db,
        game.id,
        existing.accusedPlayerId,
        existing.missionId,
      ),
      { voided: true },
    )
    return {
      accusations: result.accusations,
      players: result.players,
      missions: result.missions,
    }
  })
}

export async function dismissHostAccusation(
  db: Firestore,
  game: Game,
  accusationId: string,
): Promise<{
  accusations: Accusation[]
  players: Player[]
  missions: GameMission[]
}> {
  return runTransaction(db, async (tx) => {
    const gameSnap = await tx.get(gameRef(db, game.id))
    if (!gameSnap.exists()) {
      throw new Error('Game does not exist')
    }
    const liveGame = fromGameDocument(
      gameSnap.id,
      gameSnap.data() as GameDocument,
    )
    const accusationSnap = await tx.get(
      accusationRef(db, game.id, accusationId),
    )
    if (!accusationSnap.exists()) {
      throw new Error('Accusation does not exist')
    }
    const existing = fromAccusationDocument(
      accusationSnap.id,
      accusationSnap.data() as AccusationDocument,
    )

    const accuserSnap = await tx.get(
      playerRef(db, game.id, existing.accuserPlayerId),
    )
    if (!accuserSnap.exists()) {
      throw new Error('Accuser does not exist')
    }
    const liveAccuser = fromPlayerDocument(
      accuserSnap.id,
      accuserSnap.data() as PlayerDocument,
    )

    const catalogSnap = await tx.get(
      catalogRef(db, game.id, existing.missionId),
    )
    if (!catalogSnap.exists()) {
      throw new Error('Mission is not in the Catalog')
    }
    const catalogData = catalogSnap.data() as CatalogDocument

    const result = applyAccusationCommand(
      {
        game: liveGame,
        players: [liveAccuser],
        missions: [
          catalogAsMission({
            id: catalogSnap.id,
            ...catalogData,
          }),
        ],
        accusations: [existing],
      },
      { type: 'DismissAccusation', accusationId },
    )
    if (!result.ok) {
      throw new Error(result.reason)
    }

    const dismissed = result.accusations.find(
      (accusation) => accusation.id === accusationId,
    )
    const scored = result.players.find(
      (player) => player.id === existing.accuserPlayerId,
    )
    if (!dismissed || !scored) {
      throw new Error('Dismissed Accusation missing')
    }

    tx.update(accusationRef(db, game.id, accusationId), {
      status: dismissed.status,
    })
    tx.update(playerRef(db, game.id, scored.id), { score: scored.score })
    return {
      accusations: result.accusations,
      players: result.players,
      missions: result.missions,
    }
  })
}

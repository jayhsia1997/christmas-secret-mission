import {
  collection,
  doc,
  getDocs,
  getDoc,
  limit,
  onSnapshot,
  query,
  setDoc,
  where,
  type Firestore,
  type Unsubscribe,
  writeBatch,
} from 'firebase/firestore'
import { applyCommand } from '../../domain/game/applyCommand'
import { createGameCode } from '../../domain/game/gameCode'
import type { Game, Prize } from '../../domain/game/types'
import { fromGameDocument, toGameDocument, type GameDocument } from './mapGame'

function gameRef(db: Firestore, gameId: string) {
  return doc(db, 'games', gameId)
}

function gameCodeRef(db: Firestore, gameCode: string) {
  return doc(db, 'gameCodes', gameCode)
}

export async function createHostGame(
  db: Firestore,
  input: { hostUid: string; gameId?: string },
): Promise<Game> {
  const gameId = input.gameId ?? crypto.randomUUID()
  const gameCode = createGameCode()
  const result = applyCommand(null, {
    type: 'CreateGame',
    gameId,
    hostUid: input.hostUid,
    gameCode,
  })

  if (!result.ok) {
    throw new Error(result.reason)
  }

  const batch = writeBatch(db)
  batch.set(gameRef(db, gameId), toGameDocument(result.game))
  batch.set(gameCodeRef(db, gameCode), {
    gameId,
    hostUid: input.hostUid,
  })
  await batch.commit()

  return result.game
}

async function persistCommandResult(
  db: Firestore,
  gameId: string,
  result: ReturnType<typeof applyCommand>,
): Promise<Game> {
  if (!result.ok) {
    throw new Error(result.reason)
  }

  await setDoc(gameRef(db, gameId), toGameDocument(result.game), {
    merge: true,
  })
  return result.game
}

export async function configureHostPrizes(
  db: Firestore,
  game: Game,
  prizes: Prize[],
): Promise<Game> {
  return persistCommandResult(
    db,
    game.id,
    applyCommand(game, {
      type: 'ConfigurePrizes',
      prizes,
    }),
  )
}

export async function openHostLobby(db: Firestore, game: Game): Promise<Game> {
  return persistCommandResult(
    db,
    game.id,
    applyCommand(game, { type: 'OpenLobby' }),
  )
}

export async function getHostGame(
  db: Firestore,
  gameId: string,
): Promise<Game | null> {
  const snapshot = await getDoc(gameRef(db, gameId))
  if (!snapshot.exists()) {
    return null
  }

  return fromGameDocument(snapshot.id, snapshot.data() as GameDocument)
}

export async function findGameForHost(
  db: Firestore,
  hostUid: string,
): Promise<Game | null> {
  const snapshot = await getDocs(
    query(
      collection(db, 'games'),
      where('hostUid', '==', hostUid),
      limit(1),
    ),
  )

  const first = snapshot.docs[0]
  if (!first) {
    return null
  }

  return fromGameDocument(first.id, first.data() as GameDocument)
}

export function subscribeHostGame(
  db: Firestore,
  gameId: string,
  onGame: (game: Game | null) => void,
): Unsubscribe {
  return onSnapshot(gameRef(db, gameId), (snapshot) => {
    if (!snapshot.exists()) {
      onGame(null)
      return
    }
    onGame(fromGameDocument(snapshot.id, snapshot.data() as GameDocument))
  })
}

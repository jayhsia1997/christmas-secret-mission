import { useCallback, useEffect, useState } from 'react'
import type { Game, Prize } from '../domain/game/types'
import { firebaseInit } from '../firebase/client'
import {
  configureHostPrizes,
  createHostGame,
  findGameForHost,
  openHostLobby,
  startHostGame,
  subscribeHostGame,
} from '../firebase/games/repository'

export type HostGameState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; game: Game | null }
  | { status: 'error'; message: string }

export function useHostGame(hostUid: string | null) {
  const [gameId, setGameId] = useState<string | null>(null)
  const [loadedForUid, setLoadedForUid] = useState<string | null>(null)
  const [game, setGame] = useState<Game | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!hostUid || !firebaseInit.ok) {
      return
    }

    let cancelled = false

    void findGameForHost(firebaseInit.clients.db, hostUid)
      .then((found) => {
        if (cancelled) {
          return
        }
        setGameId(found?.id ?? null)
        setGame(found)
        setError(null)
        setLoadedForUid(hostUid)
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : String(err))
          setLoadedForUid(hostUid)
        }
      })

    return () => {
      cancelled = true
    }
  }, [hostUid])

  useEffect(() => {
    if (!gameId || !firebaseInit.ok) {
      return
    }

    return subscribeHostGame(firebaseInit.clients.db, gameId, (next) => {
      setGame(next)
      setError(null)
    })
  }, [gameId])

  const state: HostGameState = !hostUid
    ? { status: 'idle' }
    : error
      ? { status: 'error', message: error }
      : loadedForUid !== hostUid
        ? { status: 'loading' }
        : { status: 'ready', game }

  const createGame = useCallback(async () => {
    if (!hostUid || !firebaseInit.ok) {
      throw new Error('Host is not signed in')
    }

    setBusy(true)
    try {
      const created = await createHostGame(firebaseInit.clients.db, { hostUid })
      setGameId(created.id)
      setGame(created)
      setError(null)
      setLoadedForUid(hostUid)
      return created
    } finally {
      setBusy(false)
    }
  }, [hostUid])

  const savePrizes = useCallback(
    async (prizes: Prize[]) => {
      if (!firebaseInit.ok || !game) {
        throw new Error('Game is not ready')
      }

      setBusy(true)
      try {
        return await configureHostPrizes(firebaseInit.clients.db, game, prizes)
      } finally {
        setBusy(false)
      }
    },
    [game],
  )

  const openLobby = useCallback(
    async (currentGame = game) => {
      if (!firebaseInit.ok || !currentGame) {
        throw new Error('Game is not ready')
      }

      setBusy(true)
      try {
        return await openHostLobby(firebaseInit.clients.db, currentGame)
      } finally {
        setBusy(false)
      }
    },
    [game],
  )

  const startGame = useCallback(
    async (currentGame = game) => {
      if (!firebaseInit.ok || !currentGame) {
        throw new Error('Game is not ready')
      }

      setBusy(true)
      try {
        return await startHostGame(firebaseInit.clients.db, currentGame)
      } finally {
        setBusy(false)
      }
    },
    [game],
  )

  return {
    state,
    busy,
    createGame,
    savePrizes,
    openLobby,
    startGame,
  }
}

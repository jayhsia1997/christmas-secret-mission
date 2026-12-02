import { useCallback, useEffect, useState } from 'react'
import type { Game, Player } from '../domain/game/types'
import { firebaseInit } from '../firebase/client'
import {
  kickPlayer,
  reissuePlayerAccess,
  subscribePlayers,
} from '../firebase/players/repository'

export function useGamePlayers(gameId: string | null) {
  const [players, setPlayers] = useState<Player[]>([])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [subscribedGameId, setSubscribedGameId] = useState<string | null>(null)

  useEffect(() => {
    if (!gameId || !firebaseInit.ok) {
      return
    }

    return subscribePlayers(firebaseInit.clients.db, gameId, (next) => {
      setPlayers(next)
      setSubscribedGameId(gameId)
      setError(null)
    })
  }, [gameId])

  const kick = useCallback(
    async (game: Game, playerId: string) => {
      if (!firebaseInit.ok) {
        throw new Error('Firebase is not configured')
      }
      setBusy(true)
      try {
        return await kickPlayer(firebaseInit.clients.db, game, playerId)
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err)
        setError(message)
        throw err
      } finally {
        setBusy(false)
      }
    },
    [],
  )

  const reissue = useCallback(
    async (game: Game, playerId: string) => {
      if (!firebaseInit.ok) {
        throw new Error('Firebase is not configured')
      }
      setBusy(true)
      try {
        return await reissuePlayerAccess(firebaseInit.clients.db, game, playerId)
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err)
        setError(message)
        throw err
      } finally {
        setBusy(false)
      }
    },
    [],
  )

  return {
    players: subscribedGameId === gameId ? players : [],
    error,
    busy,
    kick,
    reissue,
  }
}

import { useCallback, useEffect, useState } from 'react'
import type { Accusation, Game, Player } from '../domain/game/types'
import { firebaseInit } from '../firebase/client'
import type { CatalogMission } from '../firebase/missions/mapMission'
import {
  createPlayerAccusation,
  dismissHostAccusation,
  subscribeAccusations,
  upholdHostAccusation,
} from '../firebase/accusations/repository'

export function useGameAccusations(
  gameId: string | null,
  playerUid?: string | null,
) {
  const [accusations, setAccusations] = useState<Accusation[]>([])
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!gameId || !firebaseInit.ok) {
      return
    }

    return subscribeAccusations(
      firebaseInit.clients.db,
      gameId,
      setAccusations,
      playerUid ?? undefined,
    )
  }, [gameId, playerUid])

  const createAccusation = useCallback(
    async (
      game: Game,
      accuser: Player,
      accused: Player,
      catalogMission: CatalogMission,
    ) => {
      if (!firebaseInit.ok) {
        throw new Error('Firebase is not configured')
      }

      setBusy(true)
      try {
        return await createPlayerAccusation(firebaseInit.clients.db, game, {
          accuser,
          accused,
          catalogMission,
        })
      } finally {
        setBusy(false)
      }
    },
    [],
  )

  const upholdAccusation = useCallback(async (game: Game, accusationId: string) => {
    if (!firebaseInit.ok) {
      throw new Error('Firebase is not configured')
    }

    setBusy(true)
    try {
      return await upholdHostAccusation(
        firebaseInit.clients.db,
        game,
        accusationId,
      )
    } finally {
      setBusy(false)
    }
  }, [])

  const dismissAccusation = useCallback(async (game: Game, accusationId: string) => {
    if (!firebaseInit.ok) {
      throw new Error('Firebase is not configured')
    }

    setBusy(true)
    try {
      return await dismissHostAccusation(
        firebaseInit.clients.db,
        game,
        accusationId,
      )
    } finally {
      setBusy(false)
    }
  }, [])

  return {
    accusations: gameId ? accusations : [],
    busy,
    createAccusation,
    upholdAccusation,
    dismissAccusation,
  }
}

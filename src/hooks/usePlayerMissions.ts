import { useEffect, useMemo, useState } from 'react'
import type { GameMission } from '../domain/game/types'
import { firebaseInit } from '../firebase/client'
import type {
  CatalogMission,
  PlayerMissionDocument,
} from '../firebase/missions/mapMission'
import {
  mergePlayerMissions,
  subscribeCatalog,
  subscribePlayerMissionItems,
} from '../firebase/missions/repository'

export function usePlayerMissions(gameId: string | null, playerId: string | null) {
  const [catalog, setCatalog] = useState<CatalogMission[]>([])
  const [items, setItems] = useState<Array<{ id: string; data: PlayerMissionDocument }>>([])

  useEffect(() => {
    if (!gameId || !firebaseInit.ok) {
      return
    }

    return subscribeCatalog(firebaseInit.clients.db, gameId, setCatalog)
  }, [gameId])

  useEffect(() => {
    if (!gameId || !playerId || !firebaseInit.ok) {
      return
    }

    return subscribePlayerMissionItems(
      firebaseInit.clients.db,
      gameId,
      playerId,
      setItems,
    )
  }, [gameId, playerId])

  const active = Boolean(gameId && playerId)
  const missions: GameMission[] = useMemo(() => {
    if (!playerId || !active) {
      return []
    }
    return mergePlayerMissions(catalog, items, playerId)
  }, [active, catalog, items, playerId])

  return {
    catalog: active ? catalog : [],
    missions,
  }
}
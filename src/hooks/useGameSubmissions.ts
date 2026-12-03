import { useCallback, useEffect, useState } from 'react'
import type { Game, GameMission, Player, Submission } from '../domain/game/types'
import { firebaseInit } from '../firebase/client'
import {
  approveHostSubmission,
  createPlayerSubmission,
  rejectHostSubmission,
  subscribeSubmissions,
} from '../firebase/submissions/repository'

export function useGameSubmissions(
  gameId: string | null,
  playerId?: string | null,
) {
  const [submissions, setSubmissions] = useState<Submission[]>([])
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!gameId || !firebaseInit.ok) {
      return
    }

    return subscribeSubmissions(
      firebaseInit.clients.db,
      gameId,
      setSubmissions,
      playerId ?? undefined,
    )
  }, [gameId, playerId])

  const createSubmission = useCallback(
    async (game: Game, player: Player, mission: GameMission) => {
      if (!firebaseInit.ok) {
        throw new Error('Firebase is not configured')
      }

      setBusy(true)
      try {
        return await createPlayerSubmission(firebaseInit.clients.db, game, {
          player,
          mission,
        })
      } finally {
        setBusy(false)
      }
    },
    [],
  )

  const approveSubmission = useCallback(async (game: Game, submissionId: string) => {
    if (!firebaseInit.ok) {
      throw new Error('Firebase is not configured')
    }

    setBusy(true)
    try {
      return await approveHostSubmission(
        firebaseInit.clients.db,
        game,
        submissionId,
      )
    } finally {
      setBusy(false)
    }
  }, [])

  const rejectSubmission = useCallback(async (game: Game, submissionId: string) => {
    if (!firebaseInit.ok) {
      throw new Error('Firebase is not configured')
    }

    setBusy(true)
    try {
      return await rejectHostSubmission(
        firebaseInit.clients.db,
        game,
        submissionId,
      )
    } finally {
      setBusy(false)
    }
  }, [])

  return {
    submissions: gameId ? submissions : [],
    busy,
    createSubmission,
    approveSubmission,
    rejectSubmission,
  }
}

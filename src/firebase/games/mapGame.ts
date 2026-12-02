import type { Game, GamePhase, Prize } from '../../domain/game/types'

export type GameDocument = {
  hostUid: string
  gameCode: string
  phase: GamePhase
  prizes: Prize[]
}

export function toGameDocument(game: Game): GameDocument {
  return {
    hostUid: game.hostUid,
    gameCode: game.gameCode,
    phase: game.phase,
    prizes: game.prizes,
  }
}

export function fromGameDocument(id: string, data: GameDocument): Game {
  return {
    id,
    hostUid: data.hostUid,
    gameCode: data.gameCode,
    phase: data.phase,
    prizes: data.prizes,
  }
}

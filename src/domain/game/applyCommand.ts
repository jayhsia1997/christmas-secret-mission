import type {
  Game,
  GameCommand,
  GameCommandResult,
  Prize,
} from './types'

function normalizePrizes(prizes: Prize[]): Prize[] | null {
  if (prizes.length !== 3) {
    return null
  }

  const byRank = new Map(prizes.map((prize) => [prize.rank, prize]))
  const ranks: Array<1 | 2 | 3> = [1, 2, 3]
  const normalized: Prize[] = []

  for (const rank of ranks) {
    const prize = byRank.get(rank)
    const name = prize?.name.trim() ?? ''
    if (!prize || name.length === 0) {
      return null
    }

    const description = prize.description?.trim()
    normalized.push(
      description
        ? { rank, name, description }
        : { rank, name },
    )
  }

  return normalized
}

function hasConfiguredPrizes(prizes: Prize[]): boolean {
  return normalizePrizes(prizes) !== null
}

export function applyCommand(
  game: Game | null,
  command: GameCommand,
): GameCommandResult {
  switch (command.type) {
    case 'CreateGame': {
      if (game) {
        return { ok: false, reason: 'Game already exists' }
      }

      const hostUid = command.hostUid.trim()
      const gameCode = command.gameCode.trim()
      const gameId = command.gameId.trim()

      if (!hostUid) {
        return { ok: false, reason: 'hostUid is required' }
      }
      if (!gameCode) {
        return { ok: false, reason: 'gameCode is required' }
      }
      if (!gameId) {
        return { ok: false, reason: 'gameId is required' }
      }

      return {
        ok: true,
        game: {
          id: gameId,
          hostUid,
          gameCode,
          phase: 'Setup',
          prizes: [],
        },
      }
    }

    case 'ConfigurePrizes': {
      if (!game) {
        return { ok: false, reason: 'Game does not exist' }
      }
      if (game.phase !== 'Setup') {
        return {
          ok: false,
          reason: 'Prizes can only be configured during Setup',
        }
      }

      const prizes = normalizePrizes(command.prizes)
      if (!prizes) {
        return {
          ok: false,
          reason: 'Prize name is required for ranks 1–3',
        }
      }

      return {
        ok: true,
        game: { ...game, prizes },
      }
    }

    case 'OpenLobby': {
      if (!game) {
        return { ok: false, reason: 'Game does not exist' }
      }
      if (game.phase !== 'Setup') {
        return {
          ok: false,
          reason: 'Lobby can only be opened from Setup',
        }
      }
      if (!hasConfiguredPrizes(game.prizes)) {
        return {
          ok: false,
          reason: 'Prizes for ranks 1–3 are required before Lobby',
        }
      }

      return {
        ok: true,
        game: { ...game, phase: 'Lobby' },
      }
    }
  }
}

import { describe, expect, it } from 'vitest'
import { applyCommand } from './applyCommand'
import type { Game, Prize } from './types'

const prizes: Prize[] = [
  { rank: 1, name: 'Gold cocoa', description: 'Fancy mug' },
  { rank: 2, name: 'Silver scarf' },
  { rank: 3, name: 'Bronze socks' },
]

function createdGame(overrides: Partial<Game> = {}): Game {
  return {
    id: 'game-1',
    hostUid: 'host-1',
    gameCode: 'AB12CD',
    phase: 'Setup',
    prizes: [],
    ...overrides,
  }
}

describe('applyCommand', () => {
  it('creates a Game in Setup owned by the Host', () => {
    const result = applyCommand(null, {
      type: 'CreateGame',
      gameId: 'game-1',
      hostUid: 'host-1',
      gameCode: 'AB12CD',
    })

    expect(result).toEqual({
      ok: true,
      game: {
        id: 'game-1',
        hostUid: 'host-1',
        gameCode: 'AB12CD',
        phase: 'Setup',
        prizes: [],
      },
    })
  })

  it('rejects CreateGame when a Game already exists', () => {
    const result = applyCommand(createdGame(), {
      type: 'CreateGame',
      gameId: 'game-2',
      hostUid: 'host-2',
      gameCode: 'ZZ99YY',
    })

    expect(result).toEqual({
      ok: false,
      reason: 'Game already exists',
    })
  })

  it('rejects CreateGame when hostUid or gameCode is blank', () => {
    expect(
      applyCommand(null, {
        type: 'CreateGame',
        gameId: 'game-1',
        hostUid: '  ',
        gameCode: 'AB12CD',
      }),
    ).toEqual({ ok: false, reason: 'hostUid is required' })

    expect(
      applyCommand(null, {
        type: 'CreateGame',
        gameId: 'game-1',
        hostUid: 'host-1',
        gameCode: '',
      }),
    ).toEqual({ ok: false, reason: 'gameCode is required' })
  })

  it('configures Prizes for ranks 1–3 during Setup', () => {
    const result = applyCommand(createdGame(), {
      type: 'ConfigurePrizes',
      prizes,
    })

    expect(result).toEqual({
      ok: true,
      game: createdGame({ prizes }),
    })
  })

  it('rejects ConfigurePrizes outside Setup', () => {
    const result = applyCommand(createdGame({ phase: 'Lobby', prizes }), {
      type: 'ConfigurePrizes',
      prizes: [
        { rank: 1, name: 'A' },
        { rank: 2, name: 'B' },
        { rank: 3, name: 'C' },
      ],
    })

    expect(result).toEqual({
      ok: false,
      reason: 'Prizes can only be configured during Setup',
    })
  })

  it('rejects ConfigurePrizes when ranks 1–3 names are incomplete', () => {
    const result = applyCommand(createdGame(), {
      type: 'ConfigurePrizes',
      prizes: [
        { rank: 1, name: 'Gold' },
        { rank: 2, name: '  ' },
        { rank: 3, name: 'Bronze' },
      ],
    })

    expect(result).toEqual({
      ok: false,
      reason: 'Prize name is required for ranks 1–3',
    })
  })

  it('opens Lobby from Setup after create', () => {
    const result = applyCommand(createdGame({ prizes }), {
      type: 'OpenLobby',
    })

    expect(result).toEqual({
      ok: true,
      game: createdGame({ phase: 'Lobby', prizes }),
    })
  })

  it('rejects OpenLobby when phase is not Setup', () => {
    expect(
      applyCommand(createdGame({ phase: 'Lobby', prizes }), {
        type: 'OpenLobby',
      }),
    ).toEqual({
      ok: false,
      reason: 'Lobby can only be opened from Setup',
    })

    expect(
      applyCommand(createdGame({ phase: 'InProgress', prizes }), {
        type: 'OpenLobby',
      }),
    ).toEqual({
      ok: false,
      reason: 'Lobby can only be opened from Setup',
    })
  })

  it('rejects OpenLobby when Prizes are not configured', () => {
    const result = applyCommand(createdGame(), { type: 'OpenLobby' })

    expect(result).toEqual({
      ok: false,
      reason: 'Prizes for ranks 1–3 are required before Lobby',
    })
  })

  it('rejects commands that require an existing Game', () => {
    expect(applyCommand(null, { type: 'OpenLobby' })).toEqual({
      ok: false,
      reason: 'Game does not exist',
    })

    expect(
      applyCommand(null, {
        type: 'ConfigurePrizes',
        prizes,
      }),
    ).toEqual({
      ok: false,
      reason: 'Game does not exist',
    })
  })
})

import { describe, expect, it } from 'vitest'
import {
  ACCUSATION_FAILURE_POINTS,
  ACCUSATION_SUCCESS_POINTS,
  applyAccusationCommand,
  MAX_ACCUSATIONS_PER_PLAYER,
} from './applyAccusationCommand'
import type {
  Accusation,
  Game,
  GameMission,
  Player,
  Prize,
} from './types'

const prizes: Prize[] = [
  { rank: 1, name: 'Gold cocoa' },
  { rank: 2, name: 'Silver scarf' },
  { rank: 3, name: 'Bronze socks' },
]

function inProgressGame(overrides: Partial<Game> = {}): Game {
  return {
    id: 'game-1',
    hostUid: 'host-1',
    gameCode: 'AB12CD',
    phase: 'InProgress',
    prizes,
    paused: false,
    ...overrides,
  }
}

function player(overrides: Partial<Player> = {}): Player {
  return {
    id: 'alice',
    uid: 'anon-1',
    nickname: 'Alice',
    avatarId: 'holly',
    score: 0,
    ...overrides,
  }
}

function mission(overrides: Partial<GameMission> = {}): GameMission {
  return {
    id: 'E0',
    bankId: 'E0',
    difficulty: 'Easy',
    points: 10,
    descriptionEn: 'E0 en',
    descriptionZh: 'E0 zh',
    holderPlayerId: 'bob',
    voided: false,
    ...overrides,
  }
}

function pendingAccusation(overrides: Partial<Accusation> = {}): Accusation {
  return {
    id: 'alice__0',
    accuserPlayerId: 'alice',
    accusedPlayerId: 'bob',
    missionId: 'E0',
    status: 'pending',
    ...overrides,
  }
}

describe('applyAccusationCommand CreateAccusation', () => {
  it('creates a pending Accusation against another Player and Catalog Mission', () => {
    const result = applyAccusationCommand(
      {
        game: inProgressGame(),
        players: [player(), player({ id: 'bob', uid: 'anon-2', nickname: 'Bob' })],
        missions: [mission()],
        accusations: [],
      },
      {
        type: 'CreateAccusation',
        accusationId: 'alice__0',
        accuserPlayerId: 'alice',
        accusedPlayerId: 'bob',
        missionId: 'E0',
      },
    )

    expect(result).toEqual({
      ok: true,
      players: [player(), player({ id: 'bob', uid: 'anon-2', nickname: 'Bob' })],
      missions: [mission()],
      accusations: [pendingAccusation()],
    })
  })

  it('rejects CreateAccusation outside In Progress', () => {
    expect(
      applyAccusationCommand(
        {
          game: inProgressGame({ phase: 'Lobby' }),
          players: [player(), player({ id: 'bob', uid: 'anon-2', nickname: 'Bob' })],
          missions: [mission()],
          accusations: [],
        },
        {
          type: 'CreateAccusation',
          accusationId: 'alice__0',
          accuserPlayerId: 'alice',
          accusedPlayerId: 'bob',
          missionId: 'E0',
        },
      ),
    ).toEqual({
      ok: false,
      reason: 'Accusations can only be created while In Progress',
    })
  })

  it('rejects CreateAccusation while the Game is paused', () => {
    expect(
      applyAccusationCommand(
        {
          game: inProgressGame({ paused: true }),
          players: [player(), player({ id: 'bob', uid: 'anon-2', nickname: 'Bob' })],
          missions: [mission()],
          accusations: [],
        },
        {
          type: 'CreateAccusation',
          accusationId: 'alice__0',
          accuserPlayerId: 'alice',
          accusedPlayerId: 'bob',
          missionId: 'E0',
        },
      ),
    ).toEqual({
      ok: false,
      reason: 'Accusations are blocked while the Game is paused',
    })
  })

  it('rejects CreateAccusation against self', () => {
    expect(
      applyAccusationCommand(
        {
          game: inProgressGame(),
          players: [player()],
          missions: [mission({ holderPlayerId: 'alice' })],
          accusations: [],
        },
        {
          type: 'CreateAccusation',
          accusationId: 'alice__0',
          accuserPlayerId: 'alice',
          accusedPlayerId: 'alice',
          missionId: 'E0',
        },
      ),
    ).toEqual({
      ok: false,
      reason: 'Cannot accuse yourself',
    })
  })

  it('rejects CreateAccusation when Mission is not in the Catalog', () => {
    expect(
      applyAccusationCommand(
        {
          game: inProgressGame(),
          players: [player(), player({ id: 'bob', uid: 'anon-2', nickname: 'Bob' })],
          missions: [],
          accusations: [],
        },
        {
          type: 'CreateAccusation',
          accusationId: 'alice__0',
          accuserPlayerId: 'alice',
          accusedPlayerId: 'bob',
          missionId: 'E0',
        },
      ),
    ).toEqual({
      ok: false,
      reason: 'Mission is not in the Catalog',
    })
  })

  it(`rejects CreateAccusation after ${MAX_ACCUSATIONS_PER_PLAYER} Accusations`, () => {
    const existing: Accusation[] = [
      pendingAccusation({ id: 'alice__0', status: 'dismissed' }),
      pendingAccusation({ id: 'alice__1', status: 'upheld', missionId: 'M1' }),
      pendingAccusation({ id: 'alice__2', status: 'pending', missionId: 'M2' }),
    ]

    expect(
      applyAccusationCommand(
        {
          game: inProgressGame(),
          players: [player(), player({ id: 'bob', uid: 'anon-2', nickname: 'Bob' })],
          missions: [mission()],
          accusations: existing,
        },
        {
          type: 'CreateAccusation',
          accusationId: 'alice__3',
          accuserPlayerId: 'alice',
          accusedPlayerId: 'bob',
          missionId: 'E0',
        },
      ),
    ).toEqual({
      ok: false,
      reason: `Each Player may make at most ${MAX_ACCUSATIONS_PER_PLAYER} Accusations per Game`,
    })
  })
})

describe('applyAccusationCommand UpholdAccusation', () => {
  it('upholds a pending Accusation, awards +20, and voids the held Mission', () => {
    const result = applyAccusationCommand(
      {
        game: inProgressGame(),
        players: [
          player({ score: 5 }),
          player({ id: 'bob', uid: 'anon-2', nickname: 'Bob', score: 10 }),
        ],
        missions: [mission()],
        accusations: [pendingAccusation()],
      },
      { type: 'UpholdAccusation', accusationId: 'alice__0' },
    )

    expect(result).toEqual({
      ok: true,
      players: [
        player({ score: 5 + ACCUSATION_SUCCESS_POINTS }),
        player({ id: 'bob', uid: 'anon-2', nickname: 'Bob', score: 10 }),
      ],
      missions: [mission({ voided: true })],
      accusations: [pendingAccusation({ status: 'upheld' })],
    })
  })

  it('rejects UpholdAccusation when Accusation is not pending', () => {
    expect(
      applyAccusationCommand(
        {
          game: inProgressGame(),
          players: [player(), player({ id: 'bob', uid: 'anon-2', nickname: 'Bob' })],
          missions: [mission()],
          accusations: [pendingAccusation({ status: 'dismissed' })],
        },
        { type: 'UpholdAccusation', accusationId: 'alice__0' },
      ),
    ).toEqual({
      ok: false,
      reason: 'Only pending Accusations can be upheld',
    })
  })

  it('rejects UpholdAccusation when accused Player does not hold the Mission', () => {
    expect(
      applyAccusationCommand(
        {
          game: inProgressGame(),
          players: [player(), player({ id: 'bob', uid: 'anon-2', nickname: 'Bob' })],
          missions: [mission({ holderPlayerId: 'alice' })],
          accusations: [pendingAccusation()],
        },
        { type: 'UpholdAccusation', accusationId: 'alice__0' },
      ),
    ).toEqual({
      ok: false,
      reason: 'Accused Player does not hold this Mission',
    })
  })

  it('rejects UpholdAccusation when the Mission is already voided', () => {
    expect(
      applyAccusationCommand(
        {
          game: inProgressGame(),
          players: [player(), player({ id: 'bob', uid: 'anon-2', nickname: 'Bob' })],
          missions: [mission({ voided: true })],
          accusations: [pendingAccusation()],
        },
        { type: 'UpholdAccusation', accusationId: 'alice__0' },
      ),
    ).toEqual({
      ok: false,
      reason: 'Mission is already voided',
    })
  })
})

describe('applyAccusationCommand DismissAccusation', () => {
  it('dismisses a pending Accusation and subtracts 10 from the accuser Score', () => {
    const result = applyAccusationCommand(
      {
        game: inProgressGame(),
        players: [
          player({ score: 12 }),
          player({ id: 'bob', uid: 'anon-2', nickname: 'Bob' }),
        ],
        missions: [mission()],
        accusations: [pendingAccusation()],
      },
      { type: 'DismissAccusation', accusationId: 'alice__0' },
    )

    expect(result).toEqual({
      ok: true,
      players: [
        player({ score: 12 - ACCUSATION_FAILURE_POINTS }),
        player({ id: 'bob', uid: 'anon-2', nickname: 'Bob' }),
      ],
      missions: [mission()],
      accusations: [pendingAccusation({ status: 'dismissed' })],
    })
  })

  it('rejects DismissAccusation when Accusation is not pending', () => {
    expect(
      applyAccusationCommand(
        {
          game: inProgressGame(),
          players: [player(), player({ id: 'bob', uid: 'anon-2', nickname: 'Bob' })],
          missions: [mission()],
          accusations: [pendingAccusation({ status: 'upheld' })],
        },
        { type: 'DismissAccusation', accusationId: 'alice__0' },
      ),
    ).toEqual({
      ok: false,
      reason: 'Only pending Accusations can be dismissed',
    })
  })
})

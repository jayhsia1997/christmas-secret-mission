import type {
  Game,
  GameMission,
  Player,
  Submission,
  SubmissionCommand,
  SubmissionCommandResult,
} from './types'

export type SubmissionCommandContext = {
  game: Game
  players: Player[]
  missions: GameMission[]
  submissions: Submission[]
}

function findSubmission(
  submissions: Submission[],
  submissionId: string,
): Submission | undefined {
  return submissions.find((submission) => submission.id === submissionId)
}

function findMission(
  missions: GameMission[],
  missionId: string,
): GameMission | undefined {
  return missions.find((mission) => mission.id === missionId)
}

function findPlayer(players: Player[], playerId: string): Player | undefined {
  return players.find((player) => player.id === playerId)
}

function hasBlockingSubmission(
  submissions: Submission[],
  playerId: string,
  missionId: string,
): boolean {
  return submissions.some(
    (submission) =>
      submission.playerId === playerId &&
      submission.missionId === missionId &&
      (submission.status === 'pending' || submission.status === 'approved'),
  )
}

function replaceSubmission(
  submissions: Submission[],
  next: Submission,
): Submission[] {
  return submissions.map((submission) =>
    submission.id === next.id ? next : submission,
  )
}

function replacePlayer(players: Player[], next: Player): Player[] {
  return players.map((player) => (player.id === next.id ? next : player))
}

export function applySubmissionCommand(
  context: SubmissionCommandContext,
  command: SubmissionCommand,
): SubmissionCommandResult {
  const { game, players, missions, submissions } = context

  switch (command.type) {
    case 'CreateSubmission': {
      if (game.phase !== 'InProgress') {
        return {
          ok: false,
          reason: 'Submissions can only be created while In Progress',
        }
      }
      if (game.paused) {
        return {
          ok: false,
          reason: 'Submissions are blocked while the Game is paused',
        }
      }

      const submissionId = command.submissionId.trim()
      const playerId = command.playerId.trim()
      const missionId = command.missionId.trim()
      if (!submissionId) {
        return { ok: false, reason: 'submissionId is required' }
      }
      if (!playerId) {
        return { ok: false, reason: 'playerId is required' }
      }
      if (!missionId) {
        return { ok: false, reason: 'missionId is required' }
      }
      if (!findPlayer(players, playerId)) {
        return { ok: false, reason: 'Player does not exist' }
      }

      const owned = findMission(missions, missionId)
      if (!owned || owned.holderPlayerId !== playerId) {
        return { ok: false, reason: 'Mission is not owned by this Player' }
      }
      if (owned.voided) {
        return { ok: false, reason: 'Voided Missions cannot be submitted' }
      }

      const existing = findSubmission(submissions, submissionId)
      if (existing) {
        if (existing.playerId !== playerId || existing.missionId !== missionId) {
          return { ok: false, reason: 'Submission already exists' }
        }
        if (existing.status === 'pending' || existing.status === 'approved') {
          return {
            ok: false,
            reason: 'Mission already has an open or approved Submission',
          }
        }
        return {
          ok: true,
          players,
          submissions: replaceSubmission(submissions, {
            ...existing,
            status: 'pending',
          }),
        }
      }

      if (hasBlockingSubmission(submissions, playerId, missionId)) {
        return {
          ok: false,
          reason: 'Mission already has an open or approved Submission',
        }
      }

      return {
        ok: true,
        players,
        submissions: [
          ...submissions,
          {
            id: submissionId,
            playerId,
            missionId,
            status: 'pending',
          },
        ],
      }
    }

    case 'ApproveSubmission': {
      if (game.phase !== 'InProgress') {
        return {
          ok: false,
          reason: 'Submissions can only be approved while In Progress',
        }
      }

      const existing = findSubmission(submissions, command.submissionId)
      if (!existing) {
        return { ok: false, reason: 'Submission does not exist' }
      }
      if (existing.status !== 'pending') {
        return {
          ok: false,
          reason: 'Only pending Submissions can be approved',
        }
      }

      const owned = findMission(missions, existing.missionId)
      if (!owned) {
        return { ok: false, reason: 'Mission does not exist' }
      }
      if (owned.voided) {
        return { ok: false, reason: 'Voided Missions cannot be scored' }
      }

      const seat = findPlayer(players, existing.playerId)
      if (!seat) {
        return { ok: false, reason: 'Player does not exist' }
      }

      return {
        ok: true,
        players: replacePlayer(players, {
          ...seat,
          score: seat.score + owned.points,
        }),
        submissions: replaceSubmission(submissions, {
          ...existing,
          status: 'approved',
        }),
      }
    }

    case 'RejectSubmission': {
      if (game.phase !== 'InProgress') {
        return {
          ok: false,
          reason: 'Submissions can only be rejected while In Progress',
        }
      }

      const existing = findSubmission(submissions, command.submissionId)
      if (!existing) {
        return { ok: false, reason: 'Submission does not exist' }
      }
      if (existing.status !== 'pending') {
        return {
          ok: false,
          reason: 'Only pending Submissions can be rejected',
        }
      }

      return {
        ok: true,
        players,
        submissions: replaceSubmission(submissions, {
          ...existing,
          status: 'rejected',
        }),
      }
    }
  }
}

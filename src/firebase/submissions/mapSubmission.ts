import type { Submission, SubmissionStatus } from '../../domain/game/types'

export type SubmissionDocument = {
  playerId: string
  missionId: string
  status: SubmissionStatus
}

export function toSubmissionDocument(submission: Submission): SubmissionDocument {
  return {
    playerId: submission.playerId,
    missionId: submission.missionId,
    status: submission.status,
  }
}

export function fromSubmissionDocument(
  id: string,
  data: SubmissionDocument,
): Submission {
  return {
    id,
    playerId: data.playerId,
    missionId: data.missionId,
    status: data.status,
  }
}

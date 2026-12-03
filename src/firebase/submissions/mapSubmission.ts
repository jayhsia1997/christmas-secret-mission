import type { Submission, SubmissionStatus } from '../../domain/game/types'

export type SubmissionDocument = {
  playerId: string
  missionId: string
  status: SubmissionStatus
  /** Auth uid of the Player who created the Submission (rules / queries). */
  uid: string
}

export function toSubmissionDocument(
  submission: Submission,
  uid: string,
): SubmissionDocument {
  return {
    playerId: submission.playerId,
    missionId: submission.missionId,
    status: submission.status,
    uid,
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

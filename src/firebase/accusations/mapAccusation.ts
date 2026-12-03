import type { Accusation, AccusationStatus } from '../../domain/game/types'

export type AccusationDocument = {
  accuserPlayerId: string
  accusedPlayerId: string
  missionId: string
  status: AccusationStatus
  /** Auth uid of the Player who created the Accusation (rules / queries). */
  uid: string
}

export function toAccusationDocument(
  accusation: Accusation,
  uid: string,
): AccusationDocument {
  return {
    accuserPlayerId: accusation.accuserPlayerId,
    accusedPlayerId: accusation.accusedPlayerId,
    missionId: accusation.missionId,
    status: accusation.status,
    uid,
  }
}

export function fromAccusationDocument(
  id: string,
  data: AccusationDocument,
): Accusation {
  return {
    id,
    accuserPlayerId: data.accuserPlayerId,
    accusedPlayerId: data.accusedPlayerId,
    missionId: data.missionId,
    status: data.status,
  }
}

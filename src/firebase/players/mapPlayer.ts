import type { Player } from '../../domain/game/types'

export type PlayerDocument = {
  uid: string | null
  nickname: string
  avatarId: string
}

export function toPlayerDocument(player: Player): PlayerDocument {
  return {
    uid: player.uid,
    nickname: player.nickname,
    avatarId: player.avatarId,
  }
}

export function fromPlayerDocument(id: string, data: PlayerDocument): Player {
  return {
    id,
    uid: data.uid,
    nickname: data.nickname,
    avatarId: data.avatarId,
  }
}

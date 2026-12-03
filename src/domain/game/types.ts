export type GamePhase =
  | 'Setup'
  | 'Lobby'
  | 'InProgress'
  | 'Reveal'
  | 'Results'

export type Prize = {
  rank: 1 | 2 | 3
  name: string
  description?: string
}

export type Game = {
  id: string
  hostUid: string
  gameCode: string
  phase: GamePhase
  prizes: Prize[]
}

export type Player = {
  id: string
  uid: string | null
  nickname: string
  avatarId: string
}

export type CreateGameCommand = {
  type: 'CreateGame'
  gameId: string
  hostUid: string
  gameCode: string
}

export type ConfigurePrizesCommand = {
  type: 'ConfigurePrizes'
  prizes: Prize[]
}

export type OpenLobbyCommand = {
  type: 'OpenLobby'
}

export type Difficulty = 'Easy' | 'Medium' | 'Hard'

export type MissionBankEntry = {
  id: string
  difficulty: Difficulty
  points: number
  descriptionEn: string
  descriptionZh: string
}

export type GameMission = {
  id: string
  bankId: string
  difficulty: Difficulty
  points: number
  descriptionEn: string
  descriptionZh: string
  holderPlayerId: string
  voided: boolean
}

export type StartGameCommand = {
  type: 'StartGame'
  players: Player[]
  missionBank: MissionBankEntry[]
  /** Injected RNG in [0, 1); defaults to Math.random. */
  random?: () => number
}

export type GameCommand =
  | CreateGameCommand
  | ConfigurePrizesCommand
  | OpenLobbyCommand
  | StartGameCommand

export type JoinPlayerCommand = {
  type: 'JoinPlayer'
  uid: string
  nickname: string
  avatarId: string
}

export type KickPlayerCommand = {
  type: 'KickPlayer'
  playerId: string
}

export type ReissuePlayerAccessCommand = {
  type: 'ReissuePlayerAccess'
  playerId: string
}

export type ClaimPlayerSeatCommand = {
  type: 'ClaimPlayerSeat'
  playerId: string
  uid: string
}

export type PlayerCommand =
  | JoinPlayerCommand
  | KickPlayerCommand
  | ReissuePlayerAccessCommand
  | ClaimPlayerSeatCommand

export type GameCommandRejection = {
  ok: false
  reason: string
}

export type GameCommandSuccess = {
  ok: true
  game: Game
  missions?: GameMission[]
}

export type GameCommandResult = GameCommandSuccess | GameCommandRejection

export type PlayerCommandRejection = {
  ok: false
  reason: string
}

export type PlayerCommandSuccess = {
  ok: true
  players: Player[]
}

export type PlayerCommandResult = PlayerCommandSuccess | PlayerCommandRejection

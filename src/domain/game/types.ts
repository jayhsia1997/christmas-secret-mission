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

export type GameCommand =
  | CreateGameCommand
  | ConfigurePrizesCommand
  | OpenLobbyCommand

export type GameCommandRejection = {
  ok: false
  reason: string
}

export type GameCommandSuccess = {
  ok: true
  game: Game
}

export type GameCommandResult = GameCommandSuccess | GameCommandRejection

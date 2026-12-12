export type GamePhase =
  "Setup" | "Lobby" | "MissionCheck" | "InProgress" | "Reveal" | "Results" | "Archived" | "Cancelled";

/** True while a Game occupies the Host's single unfinished-Game slot. */
export function isUnfinishedPhase(phase: GamePhase): boolean {
  return phase !== "Archived" && phase !== "Cancelled";
}

/** True once a Game has reached an irreversible terminal closure state (Archived or Cancelled). */
export function isClosedPhase(phase: GamePhase): phase is "Archived" | "Cancelled" {
  return phase === "Archived" || phase === "Cancelled";
}

export type Prize = {
  rank: 1 | 2 | 3;
  name: string;
  description?: string;
};

/** Who receives each Prize; set by Host override during Reveal or frozen at ShowResults. */
export type PrizeRecipient = {
  rank: 1 | 2 | 3;
  playerId: string;
};

/** Suggested In Progress length shown on the Live Dashboard; Host alone ends the phase. */
export const DEFAULT_SUGGESTED_DURATION_MINUTES = 60;

/** Default Accusation Rewards success delta (correct catch). */
export const DEFAULT_ACCUSATION_SUCCESS_POINTS = 5;
/** Default Accusation Rewards failure magnitude (failed catch deducted from accuser). */
export const DEFAULT_ACCUSATION_FAILURE_POINTS = 10;
/** Default per-Player Accusation Limit. */
export const DEFAULT_ACCUSATION_LIMIT = 3;
/** Upper bound for Accusation Limit (Firestore slot checks need a fixed max). */
export const MAX_ACCUSATION_LIMIT = 10;
/** Max successful Host Reassigns targeting one Player during Mission Check. */
export const MAX_MISSION_REASSIGNS_PER_PLAYER = 3;

export type Game = {
  id: string;
  hostUid: string;
  gameCode: string;
  phase: GamePhase;
  prizes: Prize[];
  /** Null until Host overrides during Reveal or ShowResults freezes Score-rank defaults. */
  prizeRecipients: PrizeRecipient[] | null;
  /** Host pause flag; Player actions like Submissions are blocked while true. */
  paused: boolean;
  /** Epoch ms when In Progress began; null before the Host starts In Progress. */
  startedAtMs: number | null;
  /** Display-only suggested duration; never auto-ends the Game. */
  suggestedDurationMinutes: number;
  /** Score awarded to the accuser on a successful Accusation; frozen after Setup. */
  accusationSuccessPoints: number;
  /** Score deducted from the accuser on a failed Accusation; frozen after Setup. */
  accusationFailurePoints: number;
  /** Max Accusations each Player may make; frozen after Setup. */
  accusationLimit: number;
  /** Epoch ms when the Game entered a terminal phase (Archived or Cancelled); null while unfinished. */
  closedAtMs: number | null;
};

export type Player = {
  id: string;
  uid: string | null;
  nickname: string;
  avatarId: string;
  score: number;
  /** True after Confirm Missions during Mission Check; cleared by revoke or Reassign. */
  missionsConfirmed: boolean;
  /** Successful Host Reassigns targeting this Player during Mission Check (cap MAX_MISSION_REASSIGNS_PER_PLAYER). */
  missionReassignCount: number;
};

export type SubmissionStatus = "pending" | "approved" | "rejected";

export type Submission = {
  id: string;
  playerId: string;
  missionId: string;
  status: SubmissionStatus;
};

export type CreateGameCommand = {
  type: "CreateGame";
  gameId: string;
  hostUid: string;
  gameCode: string;
};

export type ConfigurePrizesCommand = {
  type: "ConfigurePrizes";
  prizes: Prize[];
};

export type ConfigureAccusationRewardsCommand = {
  type: "ConfigureAccusationRewards";
  successPoints: number;
  failurePoints: number;
  accusationLimit: number;
};

export type OpenLobbyCommand = {
  type: "OpenLobby";
};

export type Difficulty = "Easy" | "Medium" | "Hard";

export type MissionBankEntry = {
  id: string;
  difficulty: Difficulty;
  points: number;
  descriptionEn: string;
  descriptionZh: string;
};

export type GameMission = {
  id: string;
  bankId: string;
  difficulty: Difficulty;
  points: number;
  descriptionEn: string;
  descriptionZh: string;
  holderPlayerId: string;
  voided: boolean;
};

export type AssignMissionsCommand = {
  type: "AssignMissions";
  players: Player[];
  missionBank: MissionBankEntry[];
  /** Injected RNG in [0, 1); defaults to Math.random. */
  random?: () => number;
};

export type StartInProgressCommand = {
  type: "StartInProgress";
  /** Injected clock for startedAtMs; defaults to Date.now(). */
  nowMs?: number;
};

export type ArchiveGameCommand = {
  type: "ArchiveGame";
  /** Injected clock for closedAtMs; defaults to Date.now(). */
  nowMs?: number;
};

export type CancelGameCommand = {
  type: "CancelGame";
  /** Injected clock for closedAtMs; defaults to Date.now(). */
  nowMs?: number;
};

export type GameCommand =
  | CreateGameCommand
  | ConfigurePrizesCommand
  | ConfigureAccusationRewardsCommand
  | OpenLobbyCommand
  | AssignMissionsCommand
  | StartInProgressCommand
  | ArchiveGameCommand
  | CancelGameCommand;

export type JoinPlayerCommand = {
  type: "JoinPlayer";
  uid: string;
  nickname: string;
  avatarId: string;
};

export type KickPlayerCommand = {
  type: "KickPlayer";
  playerId: string;
};

export type ReissuePlayerAccessCommand = {
  type: "ReissuePlayerAccess";
  playerId: string;
};

export type ClaimPlayerSeatCommand = {
  type: "ClaimPlayerSeat";
  playerId: string;
  uid: string;
};

export type ConfirmMissionsCommand = {
  type: "ConfirmMissions";
  playerId: string;
};

export type RevokeConfirmMissionsCommand = {
  type: "RevokeConfirmMissions";
  playerId: string;
};

export type PlayerCommand =
  | JoinPlayerCommand
  | KickPlayerCommand
  | ReissuePlayerAccessCommand
  | ClaimPlayerSeatCommand
  | ConfirmMissionsCommand
  | RevokeConfirmMissionsCommand;

export type CreateSubmissionCommand = {
  type: "CreateSubmission";
  submissionId: string;
  playerId: string;
  missionId: string;
};

export type ApproveSubmissionCommand = {
  type: "ApproveSubmission";
  submissionId: string;
};

export type RejectSubmissionCommand = {
  type: "RejectSubmission";
  submissionId: string;
};

export type SubmissionCommand = CreateSubmissionCommand | ApproveSubmissionCommand | RejectSubmissionCommand;

export type GameCommandRejection = {
  ok: false;
  reason: string;
};

export type GameCommandSuccess = {
  ok: true;
  game: Game;
  missions?: GameMission[];
};

export type GameCommandResult = GameCommandSuccess | GameCommandRejection;

export type PlayerCommandRejection = {
  ok: false;
  reason: string;
};

export type PlayerCommandSuccess = {
  ok: true;
  players: Player[];
};

export type PlayerCommandResult = PlayerCommandSuccess | PlayerCommandRejection;

export type SubmissionCommandRejection = {
  ok: false;
  reason: string;
};

export type SubmissionCommandSuccess = {
  ok: true;
  submissions: Submission[];
  players: Player[];
};

export type SubmissionCommandResult = SubmissionCommandSuccess | SubmissionCommandRejection;

export type AccusationStatus = "pending" | "upheld" | "dismissed";

export type Accusation = {
  id: string;
  accuserPlayerId: string;
  accusedPlayerId: string;
  missionId: string;
  status: AccusationStatus;
};

export type CreateAccusationCommand = {
  type: "CreateAccusation";
  accusationId: string;
  accuserPlayerId: string;
  accusedPlayerId: string;
  missionId: string;
};

export type ResolveAccusationCommand = {
  type: "ResolveAccusation";
  accusationId: string;
};

/** Explicit success path used by the Firestore adapter after Create. */
export type UpholdAccusationCommand = {
  type: "UpholdAccusation";
  accusationId: string;
};

/** Explicit failure path used by the Firestore adapter after Create. */
export type DismissAccusationCommand = {
  type: "DismissAccusation";
  accusationId: string;
};

export type AccusationCommand =
  CreateAccusationCommand | ResolveAccusationCommand | UpholdAccusationCommand | DismissAccusationCommand;

export type AccusationCommandRejection = {
  ok: false;
  reason: string;
};

export type AccusationCommandSuccess = {
  ok: true;
  accusations: Accusation[];
  players: Player[];
  missions: GameMission[];
};

export type AccusationCommandResult = AccusationCommandSuccess | AccusationCommandRejection;

export type PauseGameCommand = {
  type: "PauseGame";
};

export type ResumeGameCommand = {
  type: "ResumeGame";
};

export type AdjustScoreCommand = {
  type: "AdjustScore";
  playerId: string;
  delta: number;
};

export type EndInProgressCommand = {
  type: "EndInProgress";
  /** When true, pending Submissions are rejected and pending Accusations dismissed with no Score change. */
  bulkDismissPending: boolean;
};

export type HostLiveCommand = PauseGameCommand | ResumeGameCommand | AdjustScoreCommand | EndInProgressCommand;

export type HostLiveCommandRejection = {
  ok: false;
  reason: string;
};

export type HostLiveCommandSuccess = {
  ok: true;
  game: Game;
  players: Player[];
  submissions: Submission[];
  accusations: Accusation[];
};

export type HostLiveCommandResult = HostLiveCommandSuccess | HostLiveCommandRejection;

export type OverridePrizeRecipientsCommand = {
  type: "OverridePrizeRecipients";
  recipients: PrizeRecipient[];
};

export type ShowResultsCommand = {
  type: "ShowResults";
  /** When set, freezes these recipients (Host override). Otherwise uses stored override or Score defaults. */
  recipients?: PrizeRecipient[];
};

export type RevealResultsCommand = OverridePrizeRecipientsCommand | ShowResultsCommand;

export type RevealResultsCommandRejection = {
  ok: false;
  reason: string;
};

export type RevealResultsCommandSuccess = {
  ok: true;
  game: Game;
  players: Player[];
};

export type RevealResultsCommandResult = RevealResultsCommandSuccess | RevealResultsCommandRejection;

/** Successful Game actions that append Host-only Activity Log entries. */
export type ActivityLogAction =
  | { type: "JoinPlayer"; playerId: string; nickname: string }
  | { type: "KickPlayer"; playerId: string; nickname: string }
  | { type: "ReissuePlayerAccess"; playerId: string; nickname: string }
  | { type: "ClaimPlayerSeat"; playerId: string; nickname: string }
  | { type: "CreateSubmission"; submissionId: string; playerId: string; missionId: string }
  | {
      type: "ApproveSubmission";
      submissionId: string;
      playerId: string;
      missionId: string;
      scoreDelta: number;
    }
  | { type: "RejectSubmission"; submissionId: string; playerId: string; missionId: string }
  | {
      type: "UpholdAccusation";
      accusationId: string;
      accuserPlayerId: string;
      accusedPlayerId: string;
      missionId: string;
      scoreDelta: number;
    }
  | {
      type: "DismissAccusation";
      accusationId: string;
      accuserPlayerId: string;
      accusedPlayerId: string;
      missionId: string;
      scoreDelta: number;
    }
  | { type: "AdjustScore"; playerId: string; scoreDelta: number }
  | { type: "PauseGame" }
  | { type: "ResumeGame" }
  | { type: "EndInProgress" }
  | { type: "AssignMissions" }
  | { type: "ConfirmMissions"; playerId: string; nickname: string }
  | { type: "RevokeConfirmMissions"; playerId: string; nickname: string }
  | {
      type: "ReassignMission";
      playerId: string;
      nickname: string;
      previousMissionId: string;
      missionId: string;
    }
  | { type: "StartInProgress"; unconfirmedNicknames: string[] }
  | { type: "ArchiveGame" }
  | { type: "CancelGame" };

export type ActivityLogKind =
  | "playerJoined"
  | "playerKicked"
  | "playerAccessReissued"
  | "playerSeatClaimed"
  | "missionsAssigned"
  | "missionsConfirmed"
  | "missionsConfirmRevoked"
  | "missionReassigned"
  | "inProgressStarted"
  | "submissionCreated"
  | "submissionApproved"
  | "submissionRejected"
  | "accusationUpheld"
  | "accusationDismissed"
  | "scoreAdjusted"
  | "gamePaused"
  | "gameResumed"
  | "inProgressEnded"
  | "gameArchived"
  | "gameCancelled";

export type ActivityLogScoreCause = "submissionApproved" | "accusationUpheld" | "accusationDismissed" | "hostAdjust";

export type ActivityLogEntry = {
  id: string;
  atMs: number;
  kind: ActivityLogKind;
  playerId?: string;
  nickname?: string;
  submissionId?: string;
  accusationId?: string;
  accuserPlayerId?: string;
  accusedPlayerId?: string;
  missionId?: string;
  /** Catalog Mission id removed by Reassign (old text leaves the Catalog). */
  previousMissionId?: string;
  scoreDelta?: number;
  scoreCause?: ActivityLogScoreCause;
  /** Nicknames of Players who had not Confirm Missions when In Progress started; empty when all confirmed. */
  unconfirmedNicknames?: string[];
};

/** Players who have not Confirm Missions (Host warning + start Activity Log detail). */
export function unconfirmedPlayers(players: Player[]): Player[] {
  return players.filter((player) => !player.missionsConfirmed);
}

/** Remaining Host Reassigns available for a Player during Mission Check. */
export function remainingMissionReassigns(player: Player): number {
  return Math.max(0, MAX_MISSION_REASSIGNS_PER_PLAYER - player.missionReassignCount);
}

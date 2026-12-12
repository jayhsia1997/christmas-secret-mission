import type { HostLiveGateway, PlayerJoinGateway, PlayerPlayGateway, Unsubscribe } from "../app/services";
import { activityLogEntriesFor } from "../domain/game/activityLogEntriesFor";
import { applyAccusationCommand } from "../domain/game/applyAccusationCommand";
import { applyCommand } from "../domain/game/applyCommand";
import { applyHostLiveCommand } from "../domain/game/applyHostLiveCommand";
import { applyPlayerCommand, nicknameKey } from "../domain/game/applyPlayerCommand";
import { applyReassignCommand } from "../domain/game/applyReassignCommand";
import { applyRevealResultsCommand } from "../domain/game/applyRevealResultsCommand";
import { applySubmissionCommand } from "../domain/game/applySubmissionCommand";
import { canDeleteHistoryGame, selectHistoryGames } from "../domain/game/historyGames";
import {
  isClosedPhase,
  isUnfinishedPhase,
  unconfirmedPlayers,
  type Accusation,
  type ActivityLogAction,
  type ActivityLogEntry,
  type Difficulty,
  type Game,
  type GameMission,
  type GamePhase,
  type MissionBankEntry,
  type Player,
  type Submission,
} from "../domain/game/types";
import type { CatalogMission } from "../firebase/missions/mapMission";

/** How the next gateway call of a kind behaves. `hold` waits until released, to show busy/loading UI. */
export type FixtureOutcome = "succeed" | "hold" | "fail";

export type FixtureRequestKind =
  "lookup" | "join" | "submit" | "accuse" | "hostAuth" | "hostLoad" | "hostAction" | "hostHistory";

export type FixtureHostAuthMode = "signedIn" | "signedOut" | "loading" | "unconfigured";

export type FixtureState = {
  uid: string;
  uidCounter: number;
  hostAuthState: FixtureHostAuthMode;
  storedHostEmail: string | null;
  /** Which Game `findGameForHost` returns for the signed-in fixture Host. */
  hostActiveGameId: string | null;
  games: Game[];
  gameCodes: Record<string, string>;
  deletedGameCodes?: string[];
  players: Record<string, Player[]>;
  missions: Record<string, GameMission[]>;
  submissions: Record<string, Submission[]>;
  accusations: Record<string, Accusation[]>;
  activityLog: Record<string, ActivityLogEntry[]>;
  outcomes: Record<FixtureRequestKind, FixtureOutcome>;
  /** When true, Mission Bank has exactly one Easy/Medium/Hard per Player (no Reassign pool). */
  exactMissionBank: boolean;
  nextGuestIndex: number;
  submissionCounter: number;
  accusationCounter: number;
  activityLogCounter: number;
  createdGameCounter: number;
};

export const FIXTURE_LOBBY_CODE = "XMAS26";
export const FIXTURE_IN_PROGRESS_CODE = "LATE42";
export const FIXTURE_LOBBY_GAME_ID = "fixture-lobby";
export const FIXTURE_IN_PROGRESS_GAME_ID = "fixture-in-progress";
export const FIXTURE_SETUP_GAME_ID = "fixture-setup";
export const FIXTURE_SETUP_CODE = "SETUP1";
export const FIXTURE_ARCHIVED_GAME_ID = "fixture-archived";
export const FIXTURE_ARCHIVED_CODE = "PAST25";
export const FIXTURE_CANCELLED_GAME_ID = "fixture-cancelled";
export const FIXTURE_CANCELLED_CODE = "VOID24";
export const FIXTURE_OTHER_HOST_ARCHIVED_GAME_ID = "fixture-other-host-archived";
export const FIXTURE_OTHER_HOST_ARCHIVED_CODE = "OTHR99";
const STORAGE_KEY = "csm.fixture";

export const FIXTURE_FAILURE_MESSAGE = "Fixture: simulated network failure";

const GUEST_POOL: readonly Omit<Player, "id" | "score">[] = [
  { uid: "guest-noel", nickname: "Noel Wang", avatarId: "bell", missionsConfirmed: false, missionReassignCount: 0 },
  { uid: "guest-holly", nickname: "Holly Lee", avatarId: "holly", missionsConfirmed: false, missionReassignCount: 0 },
  {
    uid: "guest-long",
    nickname: "Bartholomew Winterberry",
    avatarId: "sled",
    missionsConfirmed: false,
    missionReassignCount: 0,
  },
  { uid: "guest-ivy", nickname: "Ivy Kuo", avatarId: "candle", missionsConfirmed: false, missionReassignCount: 0 },
  { uid: "guest-nick", nickname: "Nick Lin", avatarId: "mitten", missionsConfirmed: false, missionReassignCount: 0 },
];

type SeedMissionTemplate = {
  bankId: string;
  difficulty: Difficulty;
  points: number;
  descriptionEn: string;
  descriptionZh: string;
};

/** Three deterministic Missions assigned to the active Player, including long bilingual copy. */
const SELF_MISSION_TEMPLATES: readonly SeedMissionTemplate[] = [
  {
    bankId: "bank-easy-1",
    difficulty: "Easy",
    points: 10,
    descriptionEn: "Get another Player to hand you a drink or snack without directly asking for it.",
    descriptionZh: "在不直接開口要求的情況下，讓另一位 Player 主動遞給你一杯飲料或一份點心。",
  },
  {
    bankId: "bank-medium-1",
    difficulty: "Medium",
    points: 20,
    descriptionEn:
      "Casually weave three holiday movie titles into normal party conversation with two different Players in one round without anyone questioning why you mentioned them.",
    descriptionZh:
      "在同一輪派對自然對話中，分別對兩位不同的 Player 巧妙帶入三部聖誕節經典電影的片名，且不能被任何人起疑或反問你為什麼一直提到電影。",
  },
  {
    bankId: "bank-hard-1",
    difficulty: "Hard",
    points: 30,
    descriptionEn:
      "Get two Players standing near the tree to say 'Merry Christmas' at the exact same moment while taking a group photo.",
    descriptionZh: "在大家靠近聖誕樹拍合照時，透過自然引導讓兩位 Player 在同一瞬間一起說出「聖誕快樂」。",
  },
];

const OTHER_MISSION_TEMPLATES: readonly SeedMissionTemplate[] = [
  {
    bankId: "bank-easy-2",
    difficulty: "Easy",
    points: 10,
    descriptionEn: "Start a spontaneous toast that at least three Players join.",
    descriptionZh: "自然發起一次舉杯慶祝，讓至少三位 Player 跟著一起碰杯。",
  },
  {
    bankId: "bank-medium-2",
    difficulty: "Medium",
    points: 20,
    descriptionEn: "Convince someone to swap seats with you without saying you want their spot.",
    descriptionZh: "在不直接說想換位置的前提下，讓另一位 Player 主動跟你交換座位。",
  },
  {
    bankId: "bank-hard-2",
    difficulty: "Hard",
    points: 30,
    descriptionEn: "Hide a green sticker under a table coaster without anyone noticing.",
    descriptionZh: "在不被任何人發現的情況下，將綠色聖誕貼紙貼在桌上杯墊下方。",
  },
];

const HOST_EXTRA_MISSION_TEMPLATES: readonly SeedMissionTemplate[] = [
  {
    bankId: "bank-easy-3",
    difficulty: "Easy",
    points: 10,
    descriptionEn: "Compliment three different Players' holiday outfits before the timer ends.",
    descriptionZh: "在倒數結束前，自然稱讚三位不同 Player 的聖誕穿搭。",
  },
  {
    bankId: "bank-medium-3",
    difficulty: "Medium",
    points: 20,
    descriptionEn: "Get someone to hum or sing a line from a Christmas carol without asking them to sing.",
    descriptionZh: "在不直接請對方唱歌的情況下，讓另一位 Player 自然哼出一句聖誕歌旋律。",
  },
  {
    bankId: "bank-hard-3",
    difficulty: "Hard",
    points: 30,
    descriptionEn: "Place a red holiday sticker on the Host's clipboard or mug and keep it unnoticed for 3 minutes.",
    descriptionZh: "將一張紅色聖誕貼紙悄悄貼在 Host 的杯子或手板上，並維持 3 分鐘不被發現。",
  },
  {
    bankId: "bank-easy-4",
    difficulty: "Easy",
    points: 10,
    descriptionEn: "Take a selfie with two Players who are wearing red or green.",
    descriptionZh: "與兩位身上有紅色或綠色元素的 Player 自然拍一張自拍合照。",
  },
  {
    bankId: "bank-medium-4",
    difficulty: "Medium",
    points: 20,
    descriptionEn: "Start a mini conversation about favorite winter desserts with at least three Players.",
    descriptionZh: "自然開啟「最喜歡的冬天甜點」話題，並讓至少三位 Player 參與討論。",
  },
  {
    bankId: "bank-hard-4",
    difficulty: "Hard",
    points: 30,
    descriptionEn: "Convince two Players to trade snacks or drinks with each other without mentioning your Mission.",
    descriptionZh: "在不提起任何 Mission 的前提下，讓兩位 Player 互相交換彼此手上的飲料或點心。",
  },
];

function seatOf(
  player: Omit<Player, "id" | "score" | "missionsConfirmed" | "missionReassignCount"> &
    Partial<Pick<Player, "missionsConfirmed" | "missionReassignCount">>,
  score = 0
): Player {
  return {
    missionsConfirmed: false,
    missionReassignCount: 0,
    ...player,
    id: nicknameKey(player.nickname),
    score,
  };
}

function fixtureGame(id: string, gameCode: string, phase: GamePhase): Game {
  return {
    id,
    hostUid: "fixture-host",
    gameCode,
    phase,
    prizes:
      phase === "InProgress"
        ? [
            { rank: 1, name: "Winterberry Mug", description: "Limited holiday edition" },
            { rank: 2, name: "Evergreen Candle", description: "Pine & cedar scent" },
            { rank: 3, name: "Hot Cocoa Tin", description: "Dark chocolate blend" },
          ]
        : [],
    prizeRecipients: null,
    paused: false,
    startedAtMs: phase === "Setup" || phase === "Lobby" || phase === "Cancelled" ? null : Date.now() - 15 * 60 * 1000,
    suggestedDurationMinutes: 60,
    accusationSuccessPoints: 5,
    accusationFailurePoints: 10,
    accusationLimit: 3,
    closedAtMs: !isUnfinishedPhase(phase) ? Date.now() : null,
  };
}

function assignTemplates(seat: Player, templates: readonly SeedMissionTemplate[]): GameMission[] {
  return templates.map((template) => ({
    id: `m-${seat.id}-${template.difficulty.toLowerCase()}`,
    bankId: template.bankId,
    difficulty: template.difficulty,
    points: template.points,
    descriptionEn: template.descriptionEn,
    descriptionZh: template.descriptionZh,
    holderPlayerId: seat.id,
    voided: false,
  }));
}

function buildMissionsForGame(players: Player[], selfUid: string): GameMission[] {
  const selfSeat = players.find((player) => player.uid === selfUid);
  const otherSeat = players.find((player) => player.uid !== selfUid);
  return [
    ...(selfSeat ? assignTemplates(selfSeat, SELF_MISSION_TEMPLATES) : []),
    ...(otherSeat ? assignTemplates(otherSeat, OTHER_MISSION_TEMPLATES) : []),
  ];
}

function catalogClosed(mission: GameMission, submissions: Submission[]): boolean {
  return (
    mission.voided ||
    submissions.some(
      (submission) =>
        submission.missionId === mission.id && (submission.status === "pending" || submission.status === "approved")
    )
  );
}

function toCatalog(missions: GameMission[], submissions: Submission[]): CatalogMission[] {
  return missions.map((mission) => ({
    id: mission.id,
    bankId: mission.bankId,
    difficulty: mission.difficulty,
    points: mission.points,
    descriptionEn: mission.descriptionEn,
    descriptionZh: mission.descriptionZh,
    closed: catalogClosed(mission, submissions),
  }));
}

function seedHostInProgressData() {
  const ruby = seatOf({ uid: "host-ruby", nickname: "Ruby Lin", avatarId: "holly" }, 35);
  const kevin = seatOf({ uid: "host-kevin", nickname: "Kevin Wu", avatarId: "gift" }, 20);
  const mia = seatOf({ uid: "host-mia", nickname: "Mia Chen", avatarId: "star" }, 10);
  const eric = seatOf({ uid: "host-eric", nickname: "Eric Tsai", avatarId: "tree" }, 0);
  const players = [ruby, kevin, mia, eric];

  const rubyMissions = assignTemplates(ruby, HOST_EXTRA_MISSION_TEMPLATES.slice(0, 3));
  const kevinMissions = assignTemplates(kevin, SELF_MISSION_TEMPLATES);
  const miaMissions = assignTemplates(mia, OTHER_MISSION_TEMPLATES);
  const ericMissions = assignTemplates(eric, HOST_EXTRA_MISSION_TEMPLATES.slice(3, 6)).map((mission) =>
    mission.difficulty === "Hard" ? { ...mission, voided: true } : mission
  );
  const missions = [...rubyMissions, ...kevinMissions, ...miaMissions, ...ericMissions];

  const rubyEasy = rubyMissions[0];
  const rubyMedium = rubyMissions[1];
  const rubyHard = rubyMissions[2];
  const kevinEasy = kevinMissions[0];
  const kevinMedium = kevinMissions[1];
  const miaEasy = miaMissions[0];
  const ericEasy = ericMissions[0];
  const ericHard = ericMissions[2];

  const submissions: Submission[] = [
    { id: "host-sub-0001", playerId: ruby.id, missionId: rubyEasy.id, status: "approved" },
    { id: "host-sub-0002", playerId: ruby.id, missionId: rubyMedium.id, status: "approved" },
    { id: "host-sub-0003", playerId: kevin.id, missionId: kevinMedium.id, status: "approved" },
    { id: "host-sub-0004", playerId: mia.id, missionId: miaEasy.id, status: "approved" },
    { id: "host-sub-0005", playerId: eric.id, missionId: ericEasy.id, status: "approved" },
    { id: "host-sub-0006", playerId: ruby.id, missionId: rubyHard.id, status: "pending" },
    { id: "host-sub-0007", playerId: kevin.id, missionId: kevinEasy.id, status: "pending" },
  ];

  const accusations: Accusation[] = [
    {
      id: "host-acc-0001",
      accuserPlayerId: ruby.id,
      accusedPlayerId: eric.id,
      missionId: ericHard.id,
      status: "upheld",
    },
    {
      id: "host-acc-0002",
      accuserPlayerId: eric.id,
      accusedPlayerId: mia.id,
      missionId: kevinEasy.id,
      status: "dismissed",
    },
  ];

  const now = Date.now();
  const activityLog: ActivityLogEntry[] = [
    {
      id: "log-0008",
      atMs: now - 30_000,
      kind: "submissionCreated",
      submissionId: "host-sub-0007",
      playerId: kevin.id,
      missionId: kevinEasy.id,
    },
    {
      id: "log-0007",
      atMs: now - 75_000,
      kind: "submissionCreated",
      submissionId: "host-sub-0006",
      playerId: ruby.id,
      missionId: rubyHard.id,
    },
    {
      id: "log-0006",
      atMs: now - 140_000,
      kind: "accusationDismissed",
      accusationId: "host-acc-0002",
      accuserPlayerId: eric.id,
      accusedPlayerId: mia.id,
      missionId: kevinEasy.id,
      scoreDelta: -10,
      scoreCause: "accusationDismissed",
    },
    {
      id: "log-0005",
      atMs: now - 210_000,
      kind: "accusationUpheld",
      accusationId: "host-acc-0001",
      accuserPlayerId: ruby.id,
      accusedPlayerId: eric.id,
      missionId: ericHard.id,
      scoreDelta: 5,
      scoreCause: "accusationUpheld",
    },
    {
      id: "log-0004",
      atMs: now - 320_000,
      kind: "submissionApproved",
      submissionId: "host-sub-0003",
      playerId: kevin.id,
      missionId: kevinMedium.id,
      scoreDelta: 20,
      scoreCause: "submissionApproved",
    },
    {
      id: "log-0003",
      atMs: now - 410_000,
      kind: "submissionApproved",
      submissionId: "host-sub-0002",
      playerId: ruby.id,
      missionId: rubyMedium.id,
      scoreDelta: 20,
      scoreCause: "submissionApproved",
    },
    {
      id: "log-0002",
      atMs: now - 520_000,
      kind: "submissionApproved",
      submissionId: "host-sub-0004",
      playerId: mia.id,
      missionId: miaEasy.id,
      scoreDelta: 10,
      scoreCause: "submissionApproved",
    },
    {
      id: "log-0001",
      atMs: now - 850_000,
      kind: "playerJoined",
      playerId: ruby.id,
      nickname: ruby.nickname,
    },
  ];

  return { players, missions, submissions, accusations, activityLog };
}

function fixtureMissionBank(playerCount: number, exact = false): MissionBankEntry[] {
  const templates = exact
    ? SELF_MISSION_TEMPLATES
    : [...SELF_MISSION_TEMPLATES, ...OTHER_MISSION_TEMPLATES, ...HOST_EXTRA_MISSION_TEMPLATES];
  const entries: MissionBankEntry[] = [];
  for (let copy = 0; copy < Math.max(1, playerCount); copy += 1) {
    for (const template of templates) {
      entries.push({
        id: `${template.bankId}-c${copy}`,
        difficulty: template.difficulty,
        points: template.points,
        descriptionEn: template.descriptionEn,
        descriptionZh: template.descriptionZh,
      });
    }
  }
  return entries;
}

function seedArchivedHistoryData() {
  const clara = seatOf({ uid: "past-clara", nickname: "Clara Lin", avatarId: "santa" }, 40);
  const leo = seatOf({ uid: "past-leo", nickname: "Leo Wu", avatarId: "reindeer" }, 25);
  const zoe = seatOf({ uid: "past-zoe", nickname: "Zoe Chen", avatarId: "snowman" }, 10);
  const players = [clara, leo, zoe];

  const claraMissions = assignTemplates(clara, SELF_MISSION_TEMPLATES);
  const leoMissions = assignTemplates(leo, OTHER_MISSION_TEMPLATES);
  const zoeMissions = assignTemplates(zoe, HOST_EXTRA_MISSION_TEMPLATES.slice(0, 3)).map((mission) =>
    mission.difficulty === "Hard" ? { ...mission, voided: true } : mission
  );
  const missions = [...claraMissions, ...leoMissions, ...zoeMissions];

  const game: Game = {
    id: FIXTURE_ARCHIVED_GAME_ID,
    hostUid: "fixture-host",
    gameCode: FIXTURE_ARCHIVED_CODE,
    phase: "Archived",
    prizes: [
      { rank: 1, name: "Gingerbread House", description: "Handmade holiday centerpiece" },
      { rank: 2, name: "Cinnamon Candle", description: "Warm spiced winter glow" },
      { rank: 3, name: "Cocoa Gift Set", description: "Hot chocolate & marshmallows" },
    ],
    prizeRecipients: [
      { rank: 1, playerId: clara.id },
      { rank: 2, playerId: leo.id },
      { rank: 3, playerId: zoe.id },
    ],
    paused: false,
    startedAtMs: 1_765_500_000_000,
    suggestedDurationMinutes: 60,
    accusationSuccessPoints: 5,
    accusationFailurePoints: 10,
    accusationLimit: 3,
    closedAtMs: 1_765_507_200_000,
  };

  const activityLog: ActivityLogEntry[] = [
    {
      id: "past-log-0003",
      atMs: 1_765_507_200_000,
      kind: "gameArchived",
    },
    {
      id: "past-log-0002",
      atMs: 1_765_505_400_000,
      kind: "accusationUpheld",
      accusationId: "past-acc-0001",
      accuserPlayerId: leo.id,
      accusedPlayerId: zoe.id,
      missionId: zoeMissions[2].id,
      scoreDelta: 5,
      scoreCause: "accusationUpheld",
    },
    {
      id: "past-log-0001",
      atMs: 1_765_503_600_000,
      kind: "submissionApproved",
      submissionId: "past-sub-0001",
      playerId: clara.id,
      missionId: claraMissions[2].id,
      scoreDelta: 30,
      scoreCause: "submissionApproved",
    },
  ];

  return { game, players, missions, activityLog };
}

function seedCancelledHistoryData() {
  const sam = seatOf({ uid: "void-sam", nickname: "Sam Ho", avatarId: "elf" }, 0);
  const game: Game = {
    id: FIXTURE_CANCELLED_GAME_ID,
    hostUid: "fixture-host",
    gameCode: FIXTURE_CANCELLED_CODE,
    phase: "Cancelled",
    prizes: [],
    prizeRecipients: null,
    paused: false,
    startedAtMs: null,
    suggestedDurationMinutes: 60,
    accusationSuccessPoints: 5,
    accusationFailurePoints: 10,
    accusationLimit: 3,
    closedAtMs: 1_765_420_000_000,
  };

  const activityLog: ActivityLogEntry[] = [
    {
      id: "void-log-0002",
      atMs: 1_765_420_000_000,
      kind: "gameCancelled",
    },
    {
      id: "void-log-0001",
      atMs: 1_765_419_100_000,
      kind: "playerJoined",
      playerId: sam.id,
      nickname: sam.nickname,
    },
  ];

  return { game, players: [sam], missions: [] as GameMission[], activityLog };
}

function seedOtherHostArchivedGame(): Game {
  return {
    id: FIXTURE_OTHER_HOST_ARCHIVED_GAME_ID,
    hostUid: "other-fixture-host",
    gameCode: FIXTURE_OTHER_HOST_ARCHIVED_CODE,
    phase: "Archived",
    prizes: [{ rank: 1, name: "Secret Other Prize" }],
    prizeRecipients: null,
    paused: false,
    startedAtMs: 1_765_580_000_000,
    suggestedDurationMinutes: 60,
    accusationSuccessPoints: 5,
    accusationFailurePoints: 10,
    accusationLimit: 3,
    closedAtMs: 1_765_590_000_000,
  };
}

export function seedFixtureState(): FixtureState {
  const hostData = seedHostInProgressData();
  const archivedData = seedArchivedHistoryData();
  const cancelledData = seedCancelledHistoryData();
  const otherHostGame = seedOtherHostArchivedGame();
  return {
    uid: "device-1",
    uidCounter: 1,
    hostActiveGameId: FIXTURE_IN_PROGRESS_GAME_ID,
    games: [
      fixtureGame(FIXTURE_LOBBY_GAME_ID, FIXTURE_LOBBY_CODE, "Lobby"),
      fixtureGame(FIXTURE_IN_PROGRESS_GAME_ID, FIXTURE_IN_PROGRESS_CODE, "InProgress"),
      archivedData.game,
      cancelledData.game,
      otherHostGame,
    ],
    gameCodes: {
      [FIXTURE_LOBBY_CODE]: FIXTURE_LOBBY_GAME_ID,
      [FIXTURE_IN_PROGRESS_CODE]: FIXTURE_IN_PROGRESS_GAME_ID,
      [FIXTURE_ARCHIVED_CODE]: FIXTURE_ARCHIVED_GAME_ID,
      [FIXTURE_CANCELLED_CODE]: FIXTURE_CANCELLED_GAME_ID,
      [FIXTURE_OTHER_HOST_ARCHIVED_CODE]: FIXTURE_OTHER_HOST_ARCHIVED_GAME_ID,
    },
    players: {
      [FIXTURE_LOBBY_GAME_ID]: [
        seatOf({ uid: "guest-mia", nickname: "Mia Chen", avatarId: "star" }),
        seatOf({ uid: "guest-eric", nickname: "Eric Tsai", avatarId: "tree" }),
        seatOf({ uid: "guest-jason", nickname: "Jason Ho", avatarId: "gift" }),
        seatOf({ uid: null, nickname: "Ruby Lin", avatarId: "holly" }),
      ],
      [FIXTURE_IN_PROGRESS_GAME_ID]: hostData.players,
      [FIXTURE_ARCHIVED_GAME_ID]: archivedData.players,
      [FIXTURE_CANCELLED_GAME_ID]: cancelledData.players,
      [FIXTURE_OTHER_HOST_ARCHIVED_GAME_ID]: [],
    },
    missions: {
      [FIXTURE_LOBBY_GAME_ID]: [],
      [FIXTURE_IN_PROGRESS_GAME_ID]: hostData.missions,
      [FIXTURE_ARCHIVED_GAME_ID]: archivedData.missions,
      [FIXTURE_CANCELLED_GAME_ID]: cancelledData.missions,
      [FIXTURE_OTHER_HOST_ARCHIVED_GAME_ID]: [],
    },
    submissions: {
      [FIXTURE_LOBBY_GAME_ID]: [],
      [FIXTURE_IN_PROGRESS_GAME_ID]: hostData.submissions,
      [FIXTURE_ARCHIVED_GAME_ID]: [],
      [FIXTURE_CANCELLED_GAME_ID]: [],
      [FIXTURE_OTHER_HOST_ARCHIVED_GAME_ID]: [],
    },
    accusations: {
      [FIXTURE_LOBBY_GAME_ID]: [],
      [FIXTURE_IN_PROGRESS_GAME_ID]: hostData.accusations,
      [FIXTURE_ARCHIVED_GAME_ID]: [],
      [FIXTURE_CANCELLED_GAME_ID]: [],
      [FIXTURE_OTHER_HOST_ARCHIVED_GAME_ID]: [],
    },
    activityLog: {
      [FIXTURE_LOBBY_GAME_ID]: [],
      [FIXTURE_IN_PROGRESS_GAME_ID]: hostData.activityLog,
      [FIXTURE_ARCHIVED_GAME_ID]: archivedData.activityLog,
      [FIXTURE_CANCELLED_GAME_ID]: cancelledData.activityLog,
      [FIXTURE_OTHER_HOST_ARCHIVED_GAME_ID]: [],
    },
    outcomes: {
      lookup: "succeed",
      join: "succeed",
      submit: "succeed",
      accuse: "succeed",
      hostAuth: "succeed",
      hostLoad: "succeed",
      hostAction: "succeed",
      hostHistory: "succeed",
    },
    hostAuthState: "signedIn",
    storedHostEmail: null,
    exactMissionBank: false,
    nextGuestIndex: 0,
    submissionCounter: 10,
    accusationCounter: 2,
    activityLogCounter: 8,
    createdGameCounter: 1,
  };
}

function readStoredState(storage: Storage | null): FixtureState | null {
  try {
    const raw = storage?.getItem(STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<FixtureState>;
    if (
      !parsed.missions ||
      !parsed.submissions ||
      !parsed.accusations ||
      !parsed.activityLog ||
      !parsed.outcomes?.submit ||
      !parsed.outcomes?.accuse ||
      !parsed.outcomes?.hostAuth ||
      !parsed.outcomes?.hostLoad ||
      !parsed.outcomes?.hostAction ||
      !parsed.outcomes?.hostHistory ||
      !parsed.hostAuthState
    ) {
      return null;
    }
    return {
      ...(parsed as FixtureState),
      hostActiveGameId: parsed.hostActiveGameId === undefined ? FIXTURE_IN_PROGRESS_GAME_ID : parsed.hostActiveGameId,
      exactMissionBank: parsed.exactMissionBank === true,
      createdGameCounter: parsed.createdGameCounter ?? 1,
    };
  } catch {
    return null;
  }
}

/**
 * In-memory stand-in for Firebase Auth + Firestore used by the fixture preview and
 * browser tests. State survives reloads within a tab (sessionStorage) so same-device
 * rejoin behaves like Firebase's persisted anonymous session.
 */
export class FixtureBackend {
  private state: FixtureState;
  private held: (() => void)[] = [];
  private readonly listeners = new Set<() => void>();
  private readonly storage: Storage | null;

  constructor(storage: Storage | null) {
    this.storage = storage;
    this.state = readStoredState(storage) ?? seedFixtureState();
  }

  getState(): FixtureState {
    return this.state;
  }

  heldCount(): number {
    return this.held.length;
  }

  subscribe(listener: () => void): Unsubscribe {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private update(next: FixtureState) {
    this.state = next;
    try {
      this.storage?.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Storage can be unavailable (private mode); the fixture still works in-memory.
    }
    this.emit();
  }

  private emit() {
    for (const listener of this.listeners) {
      listener();
    }
  }

  private game(gameId: string): Game | null {
    return this.state.games.find((game) => game.id === gameId) ?? null;
  }

  private playersOf(gameId: string): Player[] {
    return this.state.players[gameId] ?? [];
  }

  private missionsOf(gameId: string): GameMission[] {
    return this.state.missions[gameId] ?? [];
  }

  private submissionsOf(gameId: string): Submission[] {
    return this.state.submissions[gameId] ?? [];
  }

  private accusationsOf(gameId: string): Accusation[] {
    return this.state.accusations[gameId] ?? [];
  }

  private activityLogOf(gameId: string): ActivityLogEntry[] {
    return this.state.activityLog[gameId] ?? [];
  }

  private withActivityLog(
    gameId: string,
    action: ActivityLogAction
  ): {
    activityLog: Record<string, ActivityLogEntry[]>;
    activityLogCounter: number;
  } {
    const nextCounter = this.state.activityLogCounter + 1;
    const entryId = `log-${String(nextCounter).padStart(4, "0")}`;
    const created = activityLogEntriesFor(action, { nowMs: Date.now(), entryId });
    return {
      activityLog: {
        ...this.state.activityLog,
        [gameId]: [...created, ...this.activityLogOf(gameId)],
      },
      activityLogCounter: nextCounter,
    };
  }

  clearPendingSubmissions(gameId: string) {
    this.update({
      ...this.state,
      submissions: {
        ...this.state.submissions,
        [gameId]: this.submissionsOf(gameId).filter((submission) => submission.status !== "pending"),
      },
    });
  }

  addPendingSubmission(gameId: string) {
    const liveGame = this.game(gameId);
    if (!liveGame || liveGame.phase !== "InProgress") {
      return;
    }
    const existing = this.submissionsOf(gameId);
    const eligibleMission = this.missionsOf(gameId).find(
      (mission) =>
        !mission.voided &&
        !existing.some(
          (submission) =>
            submission.missionId === mission.id && (submission.status === "pending" || submission.status === "approved")
        )
    );
    if (!eligibleMission) {
      return;
    }
    const nextCounter = this.state.submissionCounter + 1;
    const submissionId = `host-sub-${String(nextCounter).padStart(4, "0")}`;
    const result = applySubmissionCommand(
      {
        game: liveGame,
        players: this.playersOf(gameId),
        missions: this.missionsOf(gameId),
        submissions: existing,
      },
      {
        type: "CreateSubmission",
        submissionId,
        playerId: eligibleMission.holderPlayerId,
        missionId: eligibleMission.id,
      }
    );
    if (!result.ok) {
      return;
    }
    const logUpdate = this.withActivityLog(gameId, {
      type: "CreateSubmission",
      submissionId,
      playerId: eligibleMission.holderPlayerId,
      missionId: eligibleMission.id,
    });
    this.update({
      ...this.state,
      players: { ...this.state.players, [gameId]: result.players },
      submissions: { ...this.state.submissions, [gameId]: result.submissions },
      submissionCounter: nextCounter,
      ...logUpdate,
    });
  }

  private selfSeatOf(gameId: string): Player | undefined {
    return this.playersOf(gameId).find((player) => player.uid === this.state.uid);
  }

  setExactMissionBank(exact: boolean) {
    this.update({ ...this.state, exactMissionBank: exact });
  }

  setPhase(gameId: string, phase: GamePhase) {
    const existingMissions = this.missionsOf(gameId);
    const shouldSeedMissions = (phase === "MissionCheck" || phase === "InProgress") && existingMissions.length === 0;
    const nextMissions = shouldSeedMissions
      ? buildMissionsForGame(this.playersOf(gameId), this.state.uid)
      : existingMissions;

    this.update({
      ...this.state,
      games: this.state.games.map((game) =>
        game.id === gameId
          ? {
              ...game,
              phase,
              startedAtMs:
                phase === "Setup" || phase === "Lobby" || phase === "MissionCheck" || phase === "Cancelled"
                  ? null
                  : (game.startedAtMs ?? Date.now()),
              closedAtMs: !isUnfinishedPhase(phase) ? (game.closedAtMs ?? Date.now()) : null,
            }
          : game
      ),
      missions: {
        ...this.state.missions,
        [gameId]: nextMissions,
      },
    });
  }

  setPaused(gameId: string, paused: boolean) {
    this.update({
      ...this.state,
      games: this.state.games.map((game) => (game.id === gameId ? { ...game, paused } : game)),
    });
  }

  setOutcome(kind: FixtureRequestKind, outcome: FixtureOutcome) {
    this.update({ ...this.state, outcomes: { ...this.state.outcomes, [kind]: outcome } });
  }

  setHostAuthState(mode: FixtureHostAuthMode) {
    this.update({ ...this.state, hostAuthState: mode });
  }

  /** Approve or reject the latest pending Submission in a Game using real domain rules. */
  resolvePendingSubmission(gameId: string, decision: "approve" | "reject") {
    const liveGame = this.game(gameId);
    if (!liveGame) {
      return;
    }
    const submissions = this.submissionsOf(gameId);
    const pending = [...submissions].reverse().find((submission) => submission.status === "pending");
    if (!pending) {
      return;
    }

    const result = applySubmissionCommand(
      {
        game: liveGame,
        players: this.playersOf(gameId),
        missions: this.missionsOf(gameId),
        submissions,
      },
      decision === "approve"
        ? { type: "ApproveSubmission", submissionId: pending.id }
        : { type: "RejectSubmission", submissionId: pending.id }
    );
    if (!result.ok) {
      return;
    }
    this.update({
      ...this.state,
      players: { ...this.state.players, [gameId]: result.players },
      submissions: { ...this.state.submissions, [gameId]: result.submissions },
    });
  }

  /** Mark or unmark the active Player's Mission of a given Difficulty as voided. */
  setMissionVoided(gameId: string, difficulty: Difficulty, voided: boolean) {
    const selfSeat = this.selfSeatOf(gameId);
    if (!selfSeat) {
      return;
    }
    this.update({
      ...this.state,
      missions: {
        ...this.state.missions,
        [gameId]: this.missionsOf(gameId).map((mission) =>
          mission.holderPlayerId === selfSeat.id && mission.difficulty === difficulty ? { ...mission, voided } : mission
        ),
      },
    });
  }

  /** Set Easy = approved (+10 pt), Medium = rejected (retryable), Hard = voided for quick visual review. */
  applyMixedMissionStates(gameId: string) {
    const selfSeat = this.selfSeatOf(gameId);
    if (!selfSeat) {
      return;
    }
    const missions = this.missionsOf(gameId);
    const easy = missions.find((mission) => mission.holderPlayerId === selfSeat.id && mission.difficulty === "Easy");
    const medium = missions.find(
      (mission) => mission.holderPlayerId === selfSeat.id && mission.difficulty === "Medium"
    );
    if (!easy || !medium) {
      return;
    }

    const nextSubmissions: Submission[] = [
      { id: "sub-0001", playerId: selfSeat.id, missionId: easy.id, status: "approved" },
      { id: "sub-0002", playerId: selfSeat.id, missionId: medium.id, status: "rejected" },
    ];
    this.update({
      ...this.state,
      players: {
        ...this.state.players,
        [gameId]: this.playersOf(gameId).map((player) =>
          player.id === selfSeat.id ? { ...player, score: easy.points } : player
        ),
      },
      missions: {
        ...this.state.missions,
        [gameId]: missions.map((mission) =>
          mission.holderPlayerId === selfSeat.id ? { ...mission, voided: mission.difficulty === "Hard" } : mission
        ),
      },
      submissions: { ...this.state.submissions, [gameId]: nextSubmissions },
      submissionCounter: Math.max(this.state.submissionCounter, 2),
    });
  }

  /** One-click shortcut for reviewing Player missions without walking through join manually. */
  jumpToPlayerMissions() {
    const fresh = seedFixtureState();
    const selfSeat = seatOf({ uid: fresh.uid, nickname: "Kevin Wu", avatarId: "gift" });
    const players = [...fresh.players[FIXTURE_LOBBY_GAME_ID], selfSeat];
    const missions = buildMissionsForGame(players, fresh.uid);

    this.held = [];
    this.update({
      ...fresh,
      games: fresh.games.map((game) =>
        game.id === FIXTURE_LOBBY_GAME_ID ? { ...game, phase: "InProgress", startedAtMs: Date.now() } : game
      ),
      players: { ...fresh.players, [FIXTURE_LOBBY_GAME_ID]: players },
      missions: { ...fresh.missions, [FIXTURE_LOBBY_GAME_ID]: missions },
    });
  }

  /** One-click 10-Player Reveal scenario (every Player has 3 Missions) to test scrollable Player tabs. */
  jumpToTenPlayerReveal() {
    const fresh = seedFixtureState();
    const tenPlayers: Player[] = [
      seatOf({ uid: "ten-ruby", nickname: "Ruby Lin", avatarId: "reindeer" }, 55),
      seatOf({ uid: "ten-clara", nickname: "Clara Lin", avatarId: "mrs-claus" }, 45),
      seatOf({ uid: "ten-noel", nickname: "Noel Wang", avatarId: "elf" }, 40),
      seatOf({ uid: "ten-holly", nickname: "Holly Lee", avatarId: "penguin" }, 35),
      seatOf({ uid: fresh.uid, nickname: "Kevin Wu", avatarId: "santa" }, 30),
      seatOf({ uid: "ten-mia", nickname: "Mia Chen", avatarId: "star" }, 30),
      seatOf({ uid: "ten-bartholomew", nickname: "Bartholomew Winterberry", avatarId: "polar-bear" }, 20),
      seatOf({ uid: "ten-ivy", nickname: "Ivy Kuo", avatarId: "fox" }, 15),
      seatOf({ uid: "ten-nick", nickname: "Nick Lin", avatarId: "gingerbread" }, 10),
      seatOf({ uid: "ten-eric", nickname: "Eric Tsai", avatarId: "snowman" }, 0),
    ];

    const templateSets = [
      SELF_MISSION_TEMPLATES,
      OTHER_MISSION_TEMPLATES,
      HOST_EXTRA_MISSION_TEMPLATES.slice(0, 3),
      HOST_EXTRA_MISSION_TEMPLATES.slice(3, 6),
    ];
    const missions = tenPlayers.flatMap((player, index) =>
      assignTemplates(player, templateSets[index % templateSets.length]).map((mission) =>
        (player.uid === fresh.uid || player.uid === "ten-eric") && mission.difficulty === "Hard"
          ? { ...mission, voided: true }
          : mission
      )
    );

    const prizes = [
      { rank: 1 as const, name: "Winterberry Mug", description: "Limited holiday edition" },
      { rank: 2 as const, name: "Evergreen Candle", description: "Pine & cedar scent" },
      { rank: 3 as const, name: "Hot Cocoa Tin", description: "Dark chocolate blend" },
    ];

    this.held = [];
    this.update({
      ...fresh,
      hostAuthState: "signedIn",
      hostActiveGameId: FIXTURE_LOBBY_GAME_ID,
      games: fresh.games.map((game) =>
        game.id === FIXTURE_LOBBY_GAME_ID
          ? {
              ...game,
              phase: "Reveal",
              prizes,
              startedAtMs: Date.now() - 20 * 60 * 1000,
              closedAtMs: null,
            }
          : game
      ),
      players: { ...fresh.players, [FIXTURE_LOBBY_GAME_ID]: tenPlayers },
      missions: { ...fresh.missions, [FIXTURE_LOBBY_GAME_ID]: missions },
    });
  }

  /** Point the signed-in Host at no active Game so they can create one from scratch. */
  jumpToHostCreate() {
    this.held = [];
    this.update({
      ...this.state,
      hostAuthState: "signedIn",
      hostActiveGameId: null,
    });
  }

  /** Point the Host at a fresh Setup Game for Setup → Lobby → start journeys. */
  jumpToHostSetup() {
    const setupGame = fixtureGame(FIXTURE_SETUP_GAME_ID, FIXTURE_SETUP_CODE, "Setup");
    const withoutSetup = this.state.games.filter((game) => game.id !== FIXTURE_SETUP_GAME_ID);
    const remainingCodes = { ...this.state.gameCodes };
    delete remainingCodes[FIXTURE_SETUP_CODE];
    this.held = [];
    this.update({
      ...this.state,
      hostAuthState: "signedIn",
      hostActiveGameId: FIXTURE_SETUP_GAME_ID,
      games: [...withoutSetup, setupGame],
      gameCodes: { ...remainingCodes, [FIXTURE_SETUP_CODE]: FIXTURE_SETUP_GAME_ID },
      players: { ...this.state.players, [FIXTURE_SETUP_GAME_ID]: [] },
      missions: { ...this.state.missions, [FIXTURE_SETUP_GAME_ID]: [] },
      submissions: { ...this.state.submissions, [FIXTURE_SETUP_GAME_ID]: [] },
      accusations: { ...this.state.accusations, [FIXTURE_SETUP_GAME_ID]: [] },
      activityLog: { ...this.state.activityLog, [FIXTURE_SETUP_GAME_ID]: [] },
    });
  }

  /** Point the Host at the populated Lobby Game (`XMAS26`). */
  jumpToHostLobby() {
    this.held = [];
    this.update({
      ...this.state,
      hostAuthState: "signedIn",
      hostActiveGameId: FIXTURE_LOBBY_GAME_ID,
    });
  }

  /** Restore the default Host Live Dashboard Game (`LATE42`). */
  jumpToHostDashboard() {
    this.held = [];
    this.update({
      ...this.state,
      hostAuthState: "signedIn",
      hostActiveGameId: FIXTURE_IN_PROGRESS_GAME_ID,
    });
  }

  /** Remove Archived and Cancelled Games owned by the fixture Host to preview empty history. */
  clearHostHistory() {
    this.update({
      ...this.state,
      games: this.state.games.filter((game) => !(game.hostUid === "fixture-host" && isClosedPhase(game.phase))),
    });
  }

  addGuest(gameId: string) {
    const template = GUEST_POOL[this.state.nextGuestIndex % GUEST_POOL.length];
    const round = Math.floor(this.state.nextGuestIndex / GUEST_POOL.length);
    const nickname = round === 0 ? template.nickname : `${template.nickname} ${round + 1}`;
    const guest = seatOf({ ...template, nickname, uid: `${template.uid}-${round}` });
    this.update({
      ...this.state,
      players: { ...this.state.players, [gameId]: [...this.playersOf(gameId), guest] },
      nextGuestIndex: this.state.nextGuestIndex + 1,
    });
  }

  /** Remove every Player except this device's seat. */
  clearGuests(gameId: string) {
    this.update({
      ...this.state,
      players: {
        ...this.state.players,
        [gameId]: this.playersOf(gameId).filter((player) => player.uid === this.state.uid),
      },
    });
  }

  private applySelfPlayerCommand(gameId: string, type: "KickPlayer" | "ReissuePlayerAccess") {
    const liveGame = this.game(gameId);
    const selfSeat = this.selfSeatOf(gameId);
    if (!liveGame || !selfSeat) {
      return;
    }
    const result = applyPlayerCommand(
      { game: liveGame, players: this.playersOf(gameId) },
      { type, playerId: selfSeat.id }
    );
    if (!result.ok) {
      return;
    }
    const logUpdate = this.withActivityLog(gameId, {
      type,
      playerId: selfSeat.id,
      nickname: selfSeat.nickname,
    });
    this.update({
      ...this.state,
      players: { ...this.state.players, [gameId]: result.players },
      ...logUpdate,
    });
  }

  /** Simulate Host removing this device's Player seat. */
  kickSelf(gameId: string) {
    this.applySelfPlayerCommand(gameId, "KickPlayer");
  }

  /** Simulate Host reissuing access for this device's Player seat (clears uid so it can be reclaimed). */
  reissueSelf(gameId: string) {
    this.applySelfPlayerCommand(gameId, "ReissuePlayerAccess");
  }

  /** Simulate opening the Web App on another device (new anonymous identity). */
  switchDevice() {
    const uidCounter = this.state.uidCounter + 1;
    this.update({ ...this.state, uidCounter, uid: `device-${uidCounter}` });
  }

  releaseHeld() {
    const held = this.held;
    this.held = [];
    for (const release of held) {
      release();
    }
    this.emit();
  }

  reset() {
    this.held = [];
    this.update(seedFixtureState());
  }

  private async gate(kind: FixtureRequestKind): Promise<void> {
    const outcome = this.state.outcomes[kind];
    if (outcome === "fail") {
      throw new Error(FIXTURE_FAILURE_MESSAGE);
    }
    if (outcome === "hold") {
      await new Promise<void>((resolve) => {
        this.held.push(resolve);
        this.emit();
      });
    }
  }

  private async gateHostEmail(email: string): Promise<string> {
    await this.gate("hostAuth");
    const trimmed = email.trim();
    if (!trimmed) {
      throw new Error("Email is required");
    }
    return trimmed;
  }

  readonly gateway: PlayerJoinGateway = {
    ensureUser: async () => this.state.uid,
    switchUser: async () => {
      await this.gate("join");
      this.switchDevice();
      return this.state.uid;
    },
    lookupGameByCode: async (gameCode) => {
      await this.gate("lookup");
      const gameId = this.state.gameCodes[gameCode.trim().toUpperCase()];
      return gameId ? { gameId } : null;
    },
    getOpenGame: async (gameId) => {
      const game = this.game(gameId);
      return game && game.phase !== "Setup" ? game : null;
    },
    findSeatForUid: async (gameId, uid) => this.playersOf(gameId).find((player) => player.uid === uid) ?? null,
    joinOrClaimPlayer: async (game, input) => {
      await this.gate("join");
      const liveGame = this.game(game.id);
      if (!liveGame) {
        throw new Error("Game does not exist");
      }
      const players = this.playersOf(game.id);
      const existingSeat = players.find((player) => player.uid === input.uid);
      if (existingSeat) {
        return existingSeat;
      }

      const playerId = nicknameKey(input.nickname);
      const namedSeat = players.find((player) => player.id === playerId);
      if (namedSeat?.uid) {
        throw new Error("Nickname is already taken");
      }
      const result = applyPlayerCommand(
        { game: liveGame, players },
        namedSeat
          ? { type: "ClaimPlayerSeat", playerId, uid: input.uid }
          : { type: "JoinPlayer", uid: input.uid, nickname: input.nickname, avatarId: input.avatarId }
      );
      if (!result.ok) {
        throw new Error(result.reason);
      }
      const seat = result.players.find((player) => player.id === playerId);
      if (!seat) {
        throw new Error("Joined Player seat missing");
      }
      const logUpdate = this.withActivityLog(
        game.id,
        namedSeat
          ? { type: "ClaimPlayerSeat", playerId: seat.id, nickname: seat.nickname }
          : { type: "JoinPlayer", playerId: seat.id, nickname: seat.nickname }
      );
      this.update({
        ...this.state,
        players: { ...this.state.players, [game.id]: result.players },
        ...logUpdate,
      });
      return seat;
    },
    subscribeGame: (gameId, onGame) => this.watch(() => onGame(this.game(gameId))),
    subscribePlayers: (gameId, onPlayers) => this.watch(() => onPlayers(this.playersOf(gameId))),
  };

  readonly playGateway: PlayerPlayGateway = {
    subscribeCatalog: (gameId, onCatalog) =>
      this.watch(() => {
        const game = this.game(gameId);
        if (!game || game.phase === "Lobby" || game.phase === "MissionCheck" || game.phase === "Setup") {
          onCatalog([]);
          return;
        }
        onCatalog(toCatalog(this.missionsOf(gameId), this.submissionsOf(gameId)));
      }),
    subscribePlayerMissions: (gameId, playerId, onMissions) =>
      this.watch(() => onMissions(this.missionsOf(gameId).filter((mission) => mission.holderPlayerId === playerId))),
    subscribeAllPlayerMissions: (gameId, playerIds, onMissions) =>
      this.watch(() => {
        if (playerIds.length === 0) {
          onMissions([]);
          return;
        }
        const allowed = new Set(playerIds);
        onMissions(this.missionsOf(gameId).filter((mission) => allowed.has(mission.holderPlayerId)));
      }),
    subscribeSubmissions: (gameId, playerUid, onSubmissions) =>
      this.watch(() => {
        const seat = this.playersOf(gameId).find((player) => player.uid === playerUid);
        if (!seat) {
          onSubmissions([]);
          return;
        }
        onSubmissions(this.submissionsOf(gameId).filter((submission) => submission.playerId === seat.id));
      }),
    createSubmission: async (game, player, mission) => {
      await this.gate("submit");
      const liveGame = this.game(game.id);
      if (!liveGame) {
        throw new Error("Game does not exist");
      }
      const nextCounter = this.state.submissionCounter + 1;
      const submissionId = `sub-${String(nextCounter).padStart(4, "0")}`;
      const result = applySubmissionCommand(
        {
          game: liveGame,
          players: this.playersOf(game.id),
          missions: this.missionsOf(game.id),
          submissions: this.submissionsOf(game.id),
        },
        { type: "CreateSubmission", submissionId, playerId: player.id, missionId: mission.id }
      );
      if (!result.ok) {
        throw new Error(result.reason);
      }
      const created = result.submissions.find((submission) => submission.id === submissionId);
      if (!created) {
        throw new Error("Created Submission missing");
      }
      const logUpdate = this.withActivityLog(game.id, {
        type: "CreateSubmission",
        submissionId,
        playerId: player.id,
        missionId: mission.id,
      });
      this.update({
        ...this.state,
        players: { ...this.state.players, [game.id]: result.players },
        submissions: { ...this.state.submissions, [game.id]: result.submissions },
        submissionCounter: nextCounter,
        ...logUpdate,
      });
      return created;
    },
    subscribeAccusations: (gameId, playerUid, onAccusations) =>
      this.watch(() => {
        const seat = this.playersOf(gameId).find((player) => player.uid === playerUid);
        if (!seat) {
          onAccusations([]);
          return;
        }
        onAccusations(this.accusationsOf(gameId).filter((accusation) => accusation.accuserPlayerId === seat.id));
      }),
    createAccusation: async (game, accuser, accused, catalogMission) => {
      await this.gate("accuse");
      const liveGame = this.game(game.id);
      if (!liveGame) {
        throw new Error("Game does not exist");
      }
      const nextCounter = this.state.accusationCounter + 1;
      const accusationId = `acc-${String(nextCounter).padStart(4, "0")}`;
      const created = applyAccusationCommand(
        {
          game: liveGame,
          players: this.playersOf(game.id),
          missions: this.missionsOf(game.id),
          submissions: this.submissionsOf(game.id),
          accusations: this.accusationsOf(game.id),
        },
        {
          type: "CreateAccusation",
          accusationId,
          accuserPlayerId: accuser.id,
          accusedPlayerId: accused.id,
          missionId: catalogMission.id,
        }
      );
      if (!created.ok) {
        throw new Error(created.reason);
      }
      const resolved = applyAccusationCommand(
        {
          game: liveGame,
          players: created.players,
          missions: created.missions,
          submissions: this.submissionsOf(game.id),
          accusations: created.accusations,
        },
        { type: "ResolveAccusation", accusationId }
      );
      if (!resolved.ok) {
        throw new Error(resolved.reason);
      }
      const accusation = resolved.accusations.find((item) => item.id === accusationId);
      if (!accusation) {
        throw new Error("Created Accusation missing");
      }
      const logUpdate =
        accusation.status === "upheld"
          ? this.withActivityLog(game.id, {
              type: "UpholdAccusation",
              accusationId: accusation.id,
              accuserPlayerId: accusation.accuserPlayerId,
              accusedPlayerId: accusation.accusedPlayerId,
              missionId: accusation.missionId,
              scoreDelta: liveGame.accusationSuccessPoints,
            })
          : accusation.status === "dismissed"
            ? this.withActivityLog(game.id, {
                type: "DismissAccusation",
                accusationId: accusation.id,
                accuserPlayerId: accusation.accuserPlayerId,
                accusedPlayerId: accusation.accusedPlayerId,
                missionId: accusation.missionId,
                scoreDelta: -liveGame.accusationFailurePoints,
              })
            : {};
      this.update({
        ...this.state,
        players: { ...this.state.players, [game.id]: resolved.players },
        missions: { ...this.state.missions, [game.id]: resolved.missions },
        accusations: { ...this.state.accusations, [game.id]: resolved.accusations },
        accusationCounter: nextCounter,
        ...logUpdate,
      });
      return accusation;
    },
    confirmMissions: async (game, player) => {
      await this.gate("join");
      const liveGame = this.game(game.id);
      if (!liveGame) {
        throw new Error("Game does not exist");
      }
      const result = applyPlayerCommand(
        { game: liveGame, players: this.playersOf(game.id) },
        { type: "ConfirmMissions", playerId: player.id }
      );
      if (!result.ok) {
        throw new Error(result.reason);
      }
      const updated = result.players.find((seat) => seat.id === player.id);
      if (!updated) {
        throw new Error("Player does not exist");
      }
      const logUpdate = this.withActivityLog(game.id, {
        type: "ConfirmMissions",
        playerId: updated.id,
        nickname: updated.nickname,
      });
      this.update({
        ...this.state,
        players: { ...this.state.players, [game.id]: result.players },
        ...logUpdate,
      });
      return updated;
    },
    revokeConfirmMissions: async (game, player) => {
      await this.gate("join");
      const liveGame = this.game(game.id);
      if (!liveGame) {
        throw new Error("Game does not exist");
      }
      const result = applyPlayerCommand(
        { game: liveGame, players: this.playersOf(game.id) },
        { type: "RevokeConfirmMissions", playerId: player.id }
      );
      if (!result.ok) {
        throw new Error(result.reason);
      }
      const updated = result.players.find((seat) => seat.id === player.id);
      if (!updated) {
        throw new Error("Player does not exist");
      }
      const logUpdate = this.withActivityLog(game.id, {
        type: "RevokeConfirmMissions",
        playerId: updated.id,
        nickname: updated.nickname,
      });
      this.update({
        ...this.state,
        players: { ...this.state.players, [game.id]: result.players },
        ...logUpdate,
      });
      return updated;
    },
  };

  readonly hostLiveGateway: HostLiveGateway = {
    subscribeHostAuth: (onAuth) =>
      this.watch(() => {
        if (this.state.hostAuthState === "signedIn") {
          onAuth({ status: "signedIn", uid: "fixture-host" });
          return;
        }
        onAuth({ status: this.state.hostAuthState });
      }),
    isEmailSignInLink: (link = window.location.href) => {
      try {
        return new URL(link, window.location.origin).searchParams.get("hostSignInLink") === "1";
      } catch {
        return false;
      }
    },
    readStoredEmailForSignIn: () => this.state.storedHostEmail,
    sendEmailSignInLink: async (email) => {
      const trimmed = await this.gateHostEmail(email);
      this.update({ ...this.state, storedHostEmail: trimmed });
    },
    completeEmailSignInLink: async (email) => {
      await this.gateHostEmail(email);
      this.update({ ...this.state, hostAuthState: "signedIn", storedHostEmail: null });
    },
    signOut: async () => {
      this.update({ ...this.state, hostAuthState: "signedOut" });
    },
    findGameForHost: async () => {
      await this.gate("hostLoad");
      const activeId = this.state.hostActiveGameId;
      if (!activeId) {
        return null;
      }
      const active = this.game(activeId);
      return active && isUnfinishedPhase(active.phase) ? active : null;
    },
    listHistoryGames: async (hostUid) => {
      await this.gate("hostHistory");
      return selectHistoryGames(this.state.games, hostUid);
    },
    getHistoryGameDetail: async (hostUid, gameId) => {
      await this.gate("hostHistory");
      const target = this.game(gameId);
      if (!target || target.hostUid !== hostUid || !isClosedPhase(target.phase)) {
        return null;
      }
      return {
        game: target,
        players: this.playersOf(gameId),
        missions: target.phase === "Archived" ? this.missionsOf(gameId) : [],
        activityLog: this.activityLogOf(gameId),
      };
    },
    deleteHistoryGame: async (hostUid, gameId) => {
      await this.gate("hostHistory");
      this.removeClosedGame(hostUid, gameId);
    },
    createGame: async (hostUid) => {
      await this.gate("hostAction");
      const existingActive = this.state.hostActiveGameId ? this.game(this.state.hostActiveGameId) : null;
      if (existingActive && isUnfinishedPhase(existingActive.phase)) {
        throw new Error("An unfinished Game already exists");
      }

      const deletedCodes = this.state.deletedGameCodes ?? [];
      const useDefaultSetup =
        !this.game(FIXTURE_SETUP_GAME_ID) &&
        !this.state.gameCodes[FIXTURE_SETUP_CODE] &&
        !deletedCodes.includes(FIXTURE_SETUP_CODE);
      const nextCounter = useDefaultSetup ? this.state.createdGameCounter : this.state.createdGameCounter + 1;
      const gameId = useDefaultSetup ? FIXTURE_SETUP_GAME_ID : `fixture-game-${nextCounter}`;
      const gameCode = useDefaultSetup ? FIXTURE_SETUP_CODE : `NEXT${String(nextCounter).padStart(2, "0")}`;

      const result = applyCommand(null, {
        type: "CreateGame",
        gameId,
        hostUid,
        gameCode,
      });
      if (!result.ok) {
        throw new Error(result.reason);
      }
      this.update({
        ...this.state,
        hostActiveGameId: gameId,
        createdGameCounter: nextCounter,
        games: [...this.state.games, result.game],
        gameCodes: { ...this.state.gameCodes, [gameCode]: gameId },
        players: { ...this.state.players, [gameId]: [] },
        missions: { ...this.state.missions, [gameId]: [] },
        submissions: { ...this.state.submissions, [gameId]: [] },
        accusations: { ...this.state.accusations, [gameId]: [] },
        activityLog: { ...this.state.activityLog, [gameId]: [] },
      });
      return result.game;
    },
    saveSetupAndOpenLobby: async (game, input) => {
      await this.gate("hostAction");
      const liveGame = this.game(game.id);
      if (!liveGame) {
        throw new Error("Game does not exist");
      }
      const withRewards = applyCommand(liveGame, {
        type: "ConfigureAccusationRewards",
        successPoints: input.successPoints,
        failurePoints: input.failurePoints,
        accusationLimit: input.accusationLimit,
      });
      if (!withRewards.ok) {
        throw new Error(withRewards.reason);
      }
      const withPrizes = applyCommand(withRewards.game, {
        type: "ConfigurePrizes",
        prizes: input.prizes,
      });
      if (!withPrizes.ok) {
        throw new Error(withPrizes.reason);
      }
      const opened = applyCommand(withPrizes.game, { type: "OpenLobby" });
      if (!opened.ok) {
        throw new Error(opened.reason);
      }
      this.update({
        ...this.state,
        games: this.state.games.map((item) => (item.id === game.id ? opened.game : item)),
      });
      return opened.game;
    },
    assignMissions: async (game) => {
      await this.gate("hostAction");
      const liveGame = this.game(game.id);
      if (!liveGame) {
        throw new Error("Game does not exist");
      }
      const players = this.playersOf(game.id);
      const result = applyCommand(liveGame, {
        type: "AssignMissions",
        players,
        missionBank: fixtureMissionBank(players.length, this.state.exactMissionBank),
      });
      if (!result.ok) {
        throw new Error(result.reason);
      }
      const logUpdate = this.withActivityLog(game.id, { type: "AssignMissions" });
      this.update({
        ...this.state,
        games: this.state.games.map((item) => (item.id === game.id ? result.game : item)),
        missions: { ...this.state.missions, [game.id]: result.missions ?? [] },
        ...logUpdate,
      });
      return result.game;
    },
    startInProgress: async (game) => {
      await this.gate("hostAction");
      const liveGame = this.game(game.id);
      if (!liveGame) {
        throw new Error("Game does not exist");
      }
      const result = applyCommand(liveGame, { type: "StartInProgress" });
      if (!result.ok) {
        throw new Error(result.reason);
      }
      const unconfirmedNicknames = unconfirmedPlayers(this.playersOf(game.id)).map((player) => player.nickname);
      const logUpdate = this.withActivityLog(game.id, {
        type: "StartInProgress",
        unconfirmedNicknames,
      });
      this.update({
        ...this.state,
        games: this.state.games.map((item) => (item.id === game.id ? result.game : item)),
        ...logUpdate,
      });
      return result.game;
    },
    reassignMission: async (game, playerId, missionId) => {
      await this.gate("hostAction");
      const liveGame = this.game(game.id);
      if (!liveGame) {
        throw new Error("Game does not exist");
      }
      const players = this.playersOf(game.id);
      const missions = this.state.missions[game.id] ?? [];
      const result = applyReassignCommand(
        { game: liveGame, players, missions },
        {
          type: "ReassignMission",
          playerId,
          missionId,
          missionBank: fixtureMissionBank(players.length, this.state.exactMissionBank),
        }
      );
      if (!result.ok) {
        throw new Error(result.reason);
      }
      const target = result.players.find((player) => player.id === playerId);
      if (!target) {
        throw new Error("Player does not exist");
      }
      const logUpdate = this.withActivityLog(game.id, {
        type: "ReassignMission",
        playerId: target.id,
        nickname: target.nickname,
        previousMissionId: result.previousMissionId,
        missionId: result.missionId,
      });
      this.update({
        ...this.state,
        players: {
          ...this.state.players,
          [game.id]: result.players,
        },
        missions: {
          ...this.state.missions,
          [game.id]: result.missions,
        },
        ...logUpdate,
      });
    },
    kickPlayer: async (game, playerId) => {
      await this.gate("hostAction");
      const liveGame = this.game(game.id);
      if (!liveGame) {
        throw new Error("Game does not exist");
      }
      const existing = this.playersOf(game.id).find((player) => player.id === playerId);
      const result = applyPlayerCommand(
        { game: liveGame, players: this.playersOf(game.id) },
        { type: "KickPlayer", playerId }
      );
      if (!result.ok) {
        throw new Error(result.reason);
      }
      const logUpdate = existing
        ? this.withActivityLog(game.id, {
            type: "KickPlayer",
            playerId: existing.id,
            nickname: existing.nickname,
          })
        : {};
      this.update({
        ...this.state,
        players: { ...this.state.players, [game.id]: result.players },
        ...logUpdate,
      });
    },
    reissuePlayer: async (game, playerId) => {
      await this.gate("hostAction");
      const liveGame = this.game(game.id);
      if (!liveGame) {
        throw new Error("Game does not exist");
      }
      const existing = this.playersOf(game.id).find((player) => player.id === playerId);
      const result = applyPlayerCommand(
        { game: liveGame, players: this.playersOf(game.id) },
        { type: "ReissuePlayerAccess", playerId }
      );
      if (!result.ok) {
        throw new Error(result.reason);
      }
      const logUpdate = existing
        ? this.withActivityLog(game.id, {
            type: "ReissuePlayerAccess",
            playerId: existing.id,
            nickname: existing.nickname,
          })
        : {};
      this.update({
        ...this.state,
        players: { ...this.state.players, [game.id]: result.players },
        ...logUpdate,
      });
    },
    subscribeGame: (gameId, onGame) => this.watch(() => onGame(this.game(gameId))),
    subscribePlayers: (gameId, onPlayers) => this.watch(() => onPlayers(this.playersOf(gameId))),
    subscribeCatalog: (gameId, onCatalog) =>
      this.watch(() => onCatalog(toCatalog(this.missionsOf(gameId), this.submissionsOf(gameId)))),
    subscribeAllPlayerMissions: (gameId, playerIds, onMissions) =>
      this.watch(() => {
        if (playerIds.length === 0) {
          onMissions([]);
          return;
        }
        const allowed = new Set(playerIds);
        onMissions(this.missionsOf(gameId).filter((mission) => allowed.has(mission.holderPlayerId)));
      }),
    subscribeSubmissions: (gameId, onSubmissions) => this.watch(() => onSubmissions(this.submissionsOf(gameId))),
    subscribeAccusations: (gameId, onAccusations) => this.watch(() => onAccusations(this.accusationsOf(gameId))),
    subscribeActivityLog: (gameId, onEntries) => this.watch(() => onEntries(this.activityLogOf(gameId))),
    approveSubmission: async (game, submissionId) => {
      await this.gate("hostAction");
      const liveGame = this.game(game.id);
      if (!liveGame) {
        throw new Error("Game does not exist");
      }
      const submissions = this.submissionsOf(game.id);
      const missions = this.missionsOf(game.id);
      const target = submissions.find((item) => item.id === submissionId);
      const mission = target ? missions.find((item) => item.id === target.missionId) : undefined;
      const result = applySubmissionCommand(
        {
          game: liveGame,
          players: this.playersOf(game.id),
          missions,
          submissions,
        },
        { type: "ApproveSubmission", submissionId }
      );
      if (!result.ok) {
        throw new Error(result.reason);
      }
      const logUpdate =
        target && mission
          ? this.withActivityLog(game.id, {
              type: "ApproveSubmission",
              submissionId,
              playerId: target.playerId,
              missionId: target.missionId,
              scoreDelta: mission.points,
            })
          : {};
      this.update({
        ...this.state,
        players: { ...this.state.players, [game.id]: result.players },
        submissions: { ...this.state.submissions, [game.id]: result.submissions },
        ...logUpdate,
      });
    },
    rejectSubmission: async (game, submissionId) => {
      await this.gate("hostAction");
      const liveGame = this.game(game.id);
      if (!liveGame) {
        throw new Error("Game does not exist");
      }
      const submissions = this.submissionsOf(game.id);
      const target = submissions.find((item) => item.id === submissionId);
      const result = applySubmissionCommand(
        {
          game: liveGame,
          players: this.playersOf(game.id),
          missions: this.missionsOf(game.id),
          submissions,
        },
        { type: "RejectSubmission", submissionId }
      );
      if (!result.ok) {
        throw new Error(result.reason);
      }
      const logUpdate = target
        ? this.withActivityLog(game.id, {
            type: "RejectSubmission",
            submissionId,
            playerId: target.playerId,
            missionId: target.missionId,
          })
        : {};
      this.update({
        ...this.state,
        players: { ...this.state.players, [game.id]: result.players },
        submissions: { ...this.state.submissions, [game.id]: result.submissions },
        ...logUpdate,
      });
    },
    pauseGame: async (game) => {
      await this.gate("hostAction");
      const liveGame = this.game(game.id);
      if (!liveGame) {
        throw new Error("Game does not exist");
      }
      const result = applyHostLiveCommand(
        {
          game: liveGame,
          players: this.playersOf(game.id),
          submissions: this.submissionsOf(game.id),
          accusations: this.accusationsOf(game.id),
        },
        { type: "PauseGame" }
      );
      if (!result.ok) {
        throw new Error(result.reason);
      }
      const logUpdate = this.withActivityLog(game.id, { type: "PauseGame" });
      this.update({
        ...this.state,
        games: this.state.games.map((item) => (item.id === game.id ? result.game : item)),
        ...logUpdate,
      });
      return result.game;
    },
    resumeGame: async (game) => {
      await this.gate("hostAction");
      const liveGame = this.game(game.id);
      if (!liveGame) {
        throw new Error("Game does not exist");
      }
      const result = applyHostLiveCommand(
        {
          game: liveGame,
          players: this.playersOf(game.id),
          submissions: this.submissionsOf(game.id),
          accusations: this.accusationsOf(game.id),
        },
        { type: "ResumeGame" }
      );
      if (!result.ok) {
        throw new Error(result.reason);
      }
      const logUpdate = this.withActivityLog(game.id, { type: "ResumeGame" });
      this.update({
        ...this.state,
        games: this.state.games.map((item) => (item.id === game.id ? result.game : item)),
        ...logUpdate,
      });
      return result.game;
    },
    adjustScore: async (game, playerId, delta) => {
      await this.gate("hostAction");
      const liveGame = this.game(game.id);
      if (!liveGame) {
        throw new Error("Game does not exist");
      }
      const result = applyHostLiveCommand(
        {
          game: liveGame,
          players: this.playersOf(game.id),
          submissions: this.submissionsOf(game.id),
          accusations: this.accusationsOf(game.id),
        },
        { type: "AdjustScore", playerId, delta }
      );
      if (!result.ok) {
        throw new Error(result.reason);
      }
      const logUpdate = this.withActivityLog(game.id, { type: "AdjustScore", playerId, scoreDelta: delta });
      this.update({
        ...this.state,
        players: { ...this.state.players, [game.id]: result.players },
        ...logUpdate,
      });
    },
    endInProgress: async (game, bulkDismissPending) => {
      await this.gate("hostAction");
      const liveGame = this.game(game.id);
      if (!liveGame) {
        throw new Error("Game does not exist");
      }
      const result = applyHostLiveCommand(
        {
          game: liveGame,
          players: this.playersOf(game.id),
          submissions: this.submissionsOf(game.id),
          accusations: this.accusationsOf(game.id),
        },
        { type: "EndInProgress", bulkDismissPending }
      );
      if (!result.ok) {
        throw new Error(result.reason);
      }
      const logUpdate = this.withActivityLog(game.id, { type: "EndInProgress" });
      this.update({
        ...this.state,
        games: this.state.games.map((item) => (item.id === game.id ? result.game : item)),
        submissions: { ...this.state.submissions, [game.id]: result.submissions },
        accusations: { ...this.state.accusations, [game.id]: result.accusations },
        ...logUpdate,
      });
      return result.game;
    },
    showResults: async (game, recipients) => {
      await this.gate("hostAction");
      const liveGame = this.game(game.id);
      if (!liveGame) {
        throw new Error("Game does not exist");
      }
      const result = applyRevealResultsCommand(
        { game: liveGame, players: this.playersOf(game.id) },
        recipients ? { type: "ShowResults", recipients } : { type: "ShowResults" }
      );
      if (!result.ok) {
        throw new Error(result.reason);
      }
      this.update({
        ...this.state,
        games: this.state.games.map((item) => (item.id === game.id ? result.game : item)),
      });
      return result.game;
    },
    archiveGame: async (game) => {
      await this.gate("hostAction");
      const liveGame = this.game(game.id);
      if (!liveGame) {
        throw new Error("Game does not exist");
      }
      const result = applyCommand(liveGame, { type: "ArchiveGame" });
      if (!result.ok) {
        throw new Error(result.reason);
      }
      const logUpdate = this.withActivityLog(game.id, { type: "ArchiveGame" });
      this.update({
        ...this.state,
        hostActiveGameId: this.state.hostActiveGameId === game.id ? null : this.state.hostActiveGameId,
        games: this.state.games.map((item) => (item.id === game.id ? result.game : item)),
        ...logUpdate,
      });
      return result.game;
    },
    cancelGame: async (game) => {
      await this.gate("hostAction");
      const liveGame = this.game(game.id);
      if (!liveGame) {
        throw new Error("Game does not exist");
      }
      const result = applyCommand(liveGame, { type: "CancelGame" });
      if (!result.ok) {
        throw new Error(result.reason);
      }
      const logUpdate = this.withActivityLog(game.id, { type: "CancelGame" });
      this.update({
        ...this.state,
        hostActiveGameId: this.state.hostActiveGameId === game.id ? null : this.state.hostActiveGameId,
        games: this.state.games.map((item) => (item.id === game.id ? result.game : item)),
        ...logUpdate,
      });
      return result.game;
    },
  };

  /** Like Firestore onSnapshot: deliver the current value asynchronously, then on every change. */
  deleteClosedGame(gameId: string) {
    const target = this.game(gameId);
    if (!target || !isClosedPhase(target.phase)) {
      return;
    }
    this.removeClosedGame(target.hostUid, gameId);
  }

  private removeClosedGame(hostUid: string, gameId: string) {
    const target = this.game(gameId);
    if (!target) {
      throw new Error("Game does not exist");
    }
    const eligibility = canDeleteHistoryGame(target, hostUid);
    if (!eligibility.ok) {
      throw new Error(eligibility.reason);
    }

    const nextGameCodes = { ...this.state.gameCodes };
    if (nextGameCodes[target.gameCode] === gameId) {
      delete nextGameCodes[target.gameCode];
    }
    const nextPlayers = { ...this.state.players };
    delete nextPlayers[gameId];
    const nextMissions = { ...this.state.missions };
    delete nextMissions[gameId];
    const nextSubmissions = { ...this.state.submissions };
    delete nextSubmissions[gameId];
    const nextAccusations = { ...this.state.accusations };
    delete nextAccusations[gameId];
    const nextActivityLog = { ...this.state.activityLog };
    delete nextActivityLog[gameId];

    const deletedCodes = this.state.deletedGameCodes ?? [];
    this.update({
      ...this.state,
      games: this.state.games.filter((item) => item.id !== gameId),
      gameCodes: nextGameCodes,
      deletedGameCodes: deletedCodes.includes(target.gameCode) ? deletedCodes : [...deletedCodes, target.gameCode],
      players: nextPlayers,
      missions: nextMissions,
      submissions: nextSubmissions,
      accusations: nextAccusations,
      activityLog: nextActivityLog,
    });
  }

  private watch(deliver: () => void): Unsubscribe {
    let active = true;
    queueMicrotask(() => {
      if (active) {
        deliver();
      }
    });
    const unsubscribe = this.subscribe(deliver);
    return () => {
      active = false;
      unsubscribe();
    };
  }
}

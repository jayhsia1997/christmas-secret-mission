import type { PlayerJoinGateway, PlayerPlayGateway, Unsubscribe } from "../app/services";
import { applyAccusationCommand } from "../domain/game/applyAccusationCommand";
import { applyPlayerCommand, nicknameKey } from "../domain/game/applyPlayerCommand";
import { applySubmissionCommand } from "../domain/game/applySubmissionCommand";
import type { Accusation, Difficulty, Game, GameMission, GamePhase, Player, Submission } from "../domain/game/types";
import type { CatalogMission } from "../firebase/missions/mapMission";

/** How the next gateway call of a kind behaves. `hold` waits until released, to show busy/loading UI. */
export type FixtureOutcome = "succeed" | "hold" | "fail";

export type FixtureRequestKind = "lookup" | "join" | "submit";

export type FixtureState = {
  uid: string;
  uidCounter: number;
  games: Game[];
  gameCodes: Record<string, string>;
  players: Record<string, Player[]>;
  missions: Record<string, GameMission[]>;
  submissions: Record<string, Submission[]>;
  accusations: Record<string, Accusation[]>;
  outcomes: Record<FixtureRequestKind, FixtureOutcome>;
  nextGuestIndex: number;
  submissionCounter: number;
  accusationCounter: number;
};

export const FIXTURE_LOBBY_CODE = "XMAS26";
export const FIXTURE_IN_PROGRESS_CODE = "LATE42";
export const FIXTURE_LOBBY_GAME_ID = "fixture-lobby";
const FIXTURE_IN_PROGRESS_GAME_ID = "fixture-in-progress";
const STORAGE_KEY = "csm.fixture";

export const FIXTURE_FAILURE_MESSAGE = "Fixture: simulated network failure";

const GUEST_POOL: readonly Omit<Player, "id" | "score">[] = [
  { uid: "guest-noel", nickname: "Noel Wang", avatarId: "bell" },
  { uid: "guest-holly", nickname: "Holly Lee", avatarId: "holly" },
  { uid: "guest-long", nickname: "Bartholomew Winterberry", avatarId: "sled" },
  { uid: "guest-ivy", nickname: "Ivy Kuo", avatarId: "candle" },
  { uid: "guest-nick", nickname: "Nick Lin", avatarId: "mitten" },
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

function seatOf(player: Omit<Player, "id" | "score">): Player {
  return { ...player, id: nicknameKey(player.nickname), score: 0 };
}

function fixtureGame(id: string, gameCode: string, phase: GamePhase): Game {
  return {
    id,
    hostUid: "fixture-host",
    gameCode,
    phase,
    prizes: [],
    prizeRecipients: null,
    paused: false,
    startedAtMs: phase === "Lobby" ? null : Date.now(),
    suggestedDurationMinutes: 60,
    accusationSuccessPoints: 5,
    accusationFailurePoints: 10,
    accusationLimit: 3,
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

function toCatalog(missions: GameMission[]): CatalogMission[] {
  return missions.map((mission) => ({
    id: mission.id,
    bankId: mission.bankId,
    difficulty: mission.difficulty,
    points: mission.points,
    descriptionEn: mission.descriptionEn,
    descriptionZh: mission.descriptionZh,
  }));
}

export function seedFixtureState(): FixtureState {
  return {
    uid: "device-1",
    uidCounter: 1,
    games: [
      fixtureGame(FIXTURE_LOBBY_GAME_ID, FIXTURE_LOBBY_CODE, "Lobby"),
      fixtureGame(FIXTURE_IN_PROGRESS_GAME_ID, FIXTURE_IN_PROGRESS_CODE, "InProgress"),
    ],
    gameCodes: {
      [FIXTURE_LOBBY_CODE]: FIXTURE_LOBBY_GAME_ID,
      [FIXTURE_IN_PROGRESS_CODE]: FIXTURE_IN_PROGRESS_GAME_ID,
    },
    players: {
      [FIXTURE_LOBBY_GAME_ID]: [
        seatOf({ uid: "guest-mia", nickname: "Mia Chen", avatarId: "star" }),
        seatOf({ uid: "guest-eric", nickname: "Eric Tsai", avatarId: "tree" }),
        seatOf({ uid: "guest-jason", nickname: "Jason Ho", avatarId: "gift" }),
        seatOf({ uid: null, nickname: "Ruby Lin", avatarId: "holly" }),
      ],
      [FIXTURE_IN_PROGRESS_GAME_ID]: [seatOf({ uid: "guest-mia", nickname: "Mia Chen", avatarId: "star" })],
    },
    missions: {
      [FIXTURE_LOBBY_GAME_ID]: [],
      [FIXTURE_IN_PROGRESS_GAME_ID]: [],
    },
    submissions: {
      [FIXTURE_LOBBY_GAME_ID]: [],
      [FIXTURE_IN_PROGRESS_GAME_ID]: [],
    },
    accusations: {
      [FIXTURE_LOBBY_GAME_ID]: [],
      [FIXTURE_IN_PROGRESS_GAME_ID]: [],
    },
    outcomes: { lookup: "succeed", join: "succeed", submit: "succeed" },
    nextGuestIndex: 0,
    submissionCounter: 0,
    accusationCounter: 0,
  };
}

function readStoredState(storage: Storage | null): FixtureState | null {
  try {
    const raw = storage?.getItem(STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<FixtureState>;
    if (!parsed.missions || !parsed.submissions || !parsed.accusations || !parsed.outcomes?.submit) {
      return null;
    }
    return parsed as FixtureState;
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

  private selfSeatOf(gameId: string): Player | undefined {
    return this.playersOf(gameId).find((player) => player.uid === this.state.uid);
  }

  setPhase(gameId: string, phase: GamePhase) {
    const existingMissions = this.missionsOf(gameId);
    const shouldSeedMissions = phase === "InProgress" && existingMissions.length === 0;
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
              startedAtMs: phase === "Lobby" ? null : (game.startedAtMs ?? Date.now()),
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

  readonly gateway: PlayerJoinGateway = {
    ensureUser: async () => this.state.uid,
    switchUser: async () => {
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
      this.update({ ...this.state, players: { ...this.state.players, [game.id]: result.players } });
      const seat = result.players.find((player) => player.id === playerId);
      if (!seat) {
        throw new Error("Joined Player seat missing");
      }
      return seat;
    },
    subscribeGame: (gameId, onGame) => this.watch(() => onGame(this.game(gameId))),
    subscribePlayers: (gameId, onPlayers) => this.watch(() => onPlayers(this.playersOf(gameId))),
  };

  readonly playGateway: PlayerPlayGateway = {
    subscribeCatalog: (gameId, onCatalog) => this.watch(() => onCatalog(toCatalog(this.missionsOf(gameId)))),
    subscribePlayerMissions: (gameId, playerId, onMissions) =>
      this.watch(() => onMissions(this.missionsOf(gameId).filter((mission) => mission.holderPlayerId === playerId))),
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
      this.update({
        ...this.state,
        players: { ...this.state.players, [game.id]: result.players },
        submissions: { ...this.state.submissions, [game.id]: result.submissions },
        submissionCounter: nextCounter,
      });
      const created = result.submissions.find((submission) => submission.id === submissionId);
      if (!created) {
        throw new Error("Created Submission missing");
      }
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
          accusations: created.accusations,
        },
        { type: "ResolveAccusation", accusationId }
      );
      if (!resolved.ok) {
        throw new Error(resolved.reason);
      }
      this.update({
        ...this.state,
        players: { ...this.state.players, [game.id]: resolved.players },
        missions: { ...this.state.missions, [game.id]: resolved.missions },
        accusations: { ...this.state.accusations, [game.id]: resolved.accusations },
        accusationCounter: nextCounter,
      });
      const accusation = resolved.accusations.find((item) => item.id === accusationId);
      if (!accusation) {
        throw new Error("Created Accusation missing");
      }
      return accusation;
    },
  };

  /** Like Firestore onSnapshot: deliver the current value asynchronously, then on every change. */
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

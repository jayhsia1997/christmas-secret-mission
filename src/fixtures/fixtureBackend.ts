import type { PlayerJoinGateway, Unsubscribe } from "../app/services";
import { applyPlayerCommand, nicknameKey } from "../domain/game/applyPlayerCommand";
import type { Game, GamePhase, Player } from "../domain/game/types";

/** How the next gateway call of a kind behaves. `hold` waits until released, to show busy/loading UI. */
export type FixtureOutcome = "succeed" | "hold" | "fail";

export type FixtureRequestKind = "lookup" | "join";

export type FixtureState = {
  uid: string;
  uidCounter: number;
  games: Game[];
  gameCodes: Record<string, string>;
  players: Record<string, Player[]>;
  outcomes: Record<FixtureRequestKind, FixtureOutcome>;
  nextGuestIndex: number;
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
    startedAtMs: phase === "Lobby" ? null : Date.UTC(2026, 11, 13, 19, 0),
    suggestedDurationMinutes: 60,
    accusationSuccessPoints: 5,
    accusationFailurePoints: 10,
    accusationLimit: 3,
  };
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
    outcomes: { lookup: "succeed", join: "succeed" },
    nextGuestIndex: 0,
  };
}

function readStoredState(storage: Storage | null): FixtureState | null {
  try {
    const raw = storage?.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as FixtureState) : null;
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

  setPhase(gameId: string, phase: GamePhase) {
    this.update({
      ...this.state,
      games: this.state.games.map((game) => (game.id === gameId ? { ...game, phase } : game)),
    });
  }

  setOutcome(kind: FixtureRequestKind, outcome: FixtureOutcome) {
    this.update({ ...this.state, outcomes: { ...this.state.outcomes, [kind]: outcome } });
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

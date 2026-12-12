import { useCallback, useEffect, useRef, useState } from "react";
import { useAppServices, type HostAuthState } from "../app/services";
import {
  isUnfinishedPhase,
  type Accusation,
  type ActivityLogEntry,
  type Game,
  type Player,
  type Prize,
  type PrizeRecipient,
  type Submission,
} from "../domain/game/types";
import type { CatalogMission } from "../firebase/missions/mapMission";

export type HostSessionAuthState = HostAuthState | { status: "unconfigured" };

export type HostLiveGameState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; game: Game | null }
  | { status: "error"; message: string };

type ScopedList<T> = {
  scope: string;
  items: T[];
};

const EMPTY_PLAYERS: Player[] = [];
const EMPTY_CATALOG: CatalogMission[] = [];
const EMPTY_SUBMISSIONS: Submission[] = [];
const EMPTY_ACCUSATIONS: Accusation[] = [];
const EMPTY_ACTIVITY_LOG: ActivityLogEntry[] = [];

export function useHostLive() {
  const { hostLive } = useAppServices();
  const [auth, setAuth] = useState<HostSessionAuthState>(() =>
    hostLive ? { status: "loading" } : { status: "unconfigured" }
  );
  const [gameId, setGameId] = useState<string | null>(null);
  const [loadedForUid, setLoadedForUid] = useState<string | null>(null);
  const [game, setGame] = useState<Game | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [playersState, setPlayersState] = useState<ScopedList<Player>>({ scope: "", items: EMPTY_PLAYERS });
  const [catalogState, setCatalogState] = useState<ScopedList<CatalogMission>>({
    scope: "",
    items: EMPTY_CATALOG,
  });
  const [submissionsState, setSubmissionsState] = useState<ScopedList<Submission>>({
    scope: "",
    items: EMPTY_SUBMISSIONS,
  });
  const [accusationsState, setAccusationsState] = useState<ScopedList<Accusation>>({
    scope: "",
    items: EMPTY_ACCUSATIONS,
  });
  const [activityLogState, setActivityLogState] = useState<ScopedList<ActivityLogEntry>>({
    scope: "",
    items: EMPTY_ACTIVITY_LOG,
  });
  const [busy, setBusy] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const busyRef = useRef(false);

  useEffect(() => {
    if (!hostLive) {
      return;
    }
    return hostLive.subscribeHostAuth((next) => {
      setAuth(next);
      if (next.status !== "signedIn") {
        setGameId(null);
        setGame(null);
        setLoadError(null);
        setLoadedForUid(null);
      }
    });
  }, [hostLive]);

  const hostUid = auth.status === "signedIn" ? auth.uid : null;

  useEffect(() => {
    if (!hostUid || !hostLive) {
      return;
    }

    let cancelled = false;

    void hostLive
      .findGameForHost(hostUid)
      .then((found) => {
        if (cancelled) {
          return;
        }
        setGameId(found?.id ?? null);
        setGame(found);
        setLoadError(null);
        setLoadedForUid(hostUid);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : String(err));
          setLoadedForUid(hostUid);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [hostLive, hostUid]);

  const clearActiveGame = useCallback(() => {
    setGameId(null);
    setGame(null);
    setLoadError(null);
  }, []);

  useEffect(() => {
    if (!gameId || !hostLive) {
      return;
    }

    return hostLive.subscribeGame(gameId, (next) => {
      if (next && !isUnfinishedPhase(next.phase)) {
        clearActiveGame();
        return;
      }
      setGame(next);
      setLoadError(null);
    });
  }, [clearActiveGame, gameId, hostLive]);

  const gameState: HostLiveGameState = !hostUid
    ? { status: "idle" }
    : loadError
      ? { status: "error", message: loadError }
      : loadedForUid !== hostUid
        ? { status: "loading" }
        : { status: "ready", game };

  const trackedGameId =
    gameState.status === "ready" &&
    gameState.game &&
    (gameState.game.phase === "Lobby" ||
      gameState.game.phase === "MissionCheck" ||
      gameState.game.phase === "InProgress" ||
      gameState.game.phase === "Reveal" ||
      gameState.game.phase === "Results")
      ? gameState.game.id
      : null;

  const playGameId = gameState.status === "ready" && gameState.game?.phase === "InProgress" ? gameState.game.id : null;

  const catalogGameId =
    gameState.status === "ready" &&
    gameState.game &&
    (gameState.game.phase === "MissionCheck" || gameState.game.phase === "InProgress")
      ? gameState.game.id
      : null;

  const activityLogGameId =
    gameState.status === "ready" &&
    gameState.game &&
    (gameState.game.phase === "MissionCheck" ||
      gameState.game.phase === "InProgress" ||
      gameState.game.phase === "Reveal" ||
      gameState.game.phase === "Results")
      ? gameState.game.id
      : null;

  const trackedScope = trackedGameId ?? "";
  const playScope = playGameId ?? "";
  const catalogScope = catalogGameId ?? "";
  const activityLogScope = activityLogGameId ?? "";

  useEffect(() => {
    if (!trackedGameId || !hostLive) {
      return;
    }
    return hostLive.subscribePlayers(trackedGameId, (items) => setPlayersState({ scope: trackedScope, items }));
  }, [hostLive, trackedGameId, trackedScope]);

  useEffect(() => {
    if (!catalogGameId || !hostLive) {
      return;
    }
    return hostLive.subscribeCatalog(catalogGameId, (items) => setCatalogState({ scope: catalogScope, items }));
  }, [hostLive, catalogGameId, catalogScope]);

  useEffect(() => {
    if (!playGameId || !hostLive) {
      return;
    }
    return hostLive.subscribeSubmissions(playGameId, (items) => setSubmissionsState({ scope: playScope, items }));
  }, [hostLive, playGameId, playScope]);

  useEffect(() => {
    if (!playGameId || !hostLive) {
      return;
    }
    return hostLive.subscribeAccusations(playGameId, (items) => setAccusationsState({ scope: playScope, items }));
  }, [hostLive, playGameId, playScope]);

  useEffect(() => {
    if (!activityLogGameId || !hostLive) {
      return;
    }
    return hostLive.subscribeActivityLog(activityLogGameId, (items) =>
      setActivityLogState({ scope: activityLogScope, items })
    );
  }, [activityLogGameId, activityLogScope, hostLive]);

  const setActiveGame = useCallback(
    (next: Game) => {
      setGameId(next.id);
      setGame(next);
      setLoadError(null);
      if (hostUid) {
        setLoadedForUid(hostUid);
      }
    },
    [hostUid]
  );

  const runLiveCommand = useCallback(
    async <T>(actionKey: string, command: () => Promise<T>): Promise<T | undefined> => {
      if (!hostLive) {
        throw new Error("Host service is not configured");
      }
      if (busyRef.current) {
        return undefined;
      }
      busyRef.current = true;
      setBusy(true);
      setBusyAction(actionKey);
      try {
        return await command();
      } finally {
        busyRef.current = false;
        setBusy(false);
        setBusyAction(null);
      }
    },
    [hostLive]
  );

  const signOut = useCallback(async () => {
    if (!hostLive) {
      return;
    }
    await hostLive.signOut();
  }, [hostLive]);

  const approveSubmission = useCallback(
    (currentGame: Game, submissionId: string) =>
      runLiveCommand(`approve:${submissionId}`, () => hostLive!.approveSubmission(currentGame, submissionId)),
    [hostLive, runLiveCommand]
  );

  const rejectSubmission = useCallback(
    (currentGame: Game, submissionId: string) =>
      runLiveCommand(`reject:${submissionId}`, () => hostLive!.rejectSubmission(currentGame, submissionId)),
    [hostLive, runLiveCommand]
  );

  const pauseGame = useCallback(
    (currentGame: Game) => runLiveCommand("pause", () => hostLive!.pauseGame(currentGame)),
    [hostLive, runLiveCommand]
  );

  const resumeGame = useCallback(
    (currentGame: Game) => runLiveCommand("resume", () => hostLive!.resumeGame(currentGame)),
    [hostLive, runLiveCommand]
  );

  const adjustScore = useCallback(
    (currentGame: Game, playerId: string, delta: number) =>
      runLiveCommand(`score:${playerId}`, () => hostLive!.adjustScore(currentGame, playerId, delta)),
    [hostLive, runLiveCommand]
  );

  const endInProgress = useCallback(
    (currentGame: Game, bulkDismissPending: boolean) =>
      runLiveCommand("end", () => hostLive!.endInProgress(currentGame, bulkDismissPending)),
    [hostLive, runLiveCommand]
  );

  const showResults = useCallback(
    (currentGame: Game, recipients?: PrizeRecipient[]) =>
      runLiveCommand("showResults", () => hostLive!.showResults(currentGame, recipients)),
    [hostLive, runLiveCommand]
  );

  const archiveGame = useCallback(
    async (currentGame: Game) => {
      const archived = await runLiveCommand("archive", () => hostLive!.archiveGame(currentGame));
      if (archived) {
        clearActiveGame();
      }
      return archived;
    },
    [clearActiveGame, hostLive, runLiveCommand]
  );

  const cancelGame = useCallback(
    async (currentGame: Game) => {
      const cancelled = await runLiveCommand("cancel", () => hostLive!.cancelGame(currentGame));
      if (cancelled) {
        clearActiveGame();
      }
      return cancelled;
    },
    [clearActiveGame, hostLive, runLiveCommand]
  );

  const createGame = useCallback(
    async (hostUid: string) => {
      const created = await runLiveCommand("create", () => hostLive!.createGame(hostUid));
      if (created) {
        setActiveGame(created);
      }
      return created;
    },
    [hostLive, runLiveCommand, setActiveGame]
  );

  const saveAndOpenLobby = useCallback(
    (
      currentGame: Game,
      accusationRewards: { successPoints: number; failurePoints: number; accusationLimit: number },
      prizes: Prize[]
    ) =>
      runLiveCommand("openLobby", () =>
        hostLive!.saveSetupAndOpenLobby(currentGame, {
          ...accusationRewards,
          prizes,
        })
      ),
    [hostLive, runLiveCommand]
  );

  const assignMissions = useCallback(
    (currentGame: Game) => runLiveCommand("assign", () => hostLive!.assignMissions(currentGame)),
    [hostLive, runLiveCommand]
  );

  const startInProgress = useCallback(
    (currentGame: Game) => runLiveCommand("start", () => hostLive!.startInProgress(currentGame)),
    [hostLive, runLiveCommand]
  );

  const kickPlayer = useCallback(
    (currentGame: Game, playerId: string) =>
      runLiveCommand(`kick:${playerId}`, () => hostLive!.kickPlayer(currentGame, playerId)),
    [hostLive, runLiveCommand]
  );

  const reissuePlayer = useCallback(
    (currentGame: Game, playerId: string) =>
      runLiveCommand(`reissue:${playerId}`, () => hostLive!.reissuePlayer(currentGame, playerId)),
    [hostLive, runLiveCommand]
  );

  const reassignMission = useCallback(
    (currentGame: Game, playerId: string, missionId: string) =>
      runLiveCommand(`reassign:${playerId}:${missionId}`, () =>
        hostLive!.reassignMission(currentGame, playerId, missionId)
      ),
    [hostLive, runLiveCommand]
  );

  return {
    auth,
    gameState,
    players: trackedGameId && playersState.scope === trackedScope ? playersState.items : EMPTY_PLAYERS,
    catalog: catalogGameId && catalogState.scope === catalogScope ? catalogState.items : EMPTY_CATALOG,
    submissions: playGameId && submissionsState.scope === playScope ? submissionsState.items : EMPTY_SUBMISSIONS,
    accusations: playGameId && accusationsState.scope === playScope ? accusationsState.items : EMPTY_ACCUSATIONS,
    activityLog:
      activityLogGameId && activityLogState.scope === activityLogScope ? activityLogState.items : EMPTY_ACTIVITY_LOG,
    busy,
    busyAction,
    setActiveGame,
    signOut,
    createGame,
    saveAndOpenLobby,
    assignMissions,
    startInProgress,
    reassignMission,
    kickPlayer,
    reissuePlayer,
    approveSubmission,
    rejectSubmission,
    pauseGame,
    resumeGame,
    adjustScore,
    endInProgress,
    showResults,
    archiveGame,
    cancelGame,
  };
}

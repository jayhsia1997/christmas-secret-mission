import { useCallback, useEffect, useState } from "react";
import { useAppServices, type HostAuthState } from "../app/services";
import type { Accusation, ActivityLogEntry, Game, Player, Prize, Submission } from "../domain/game/types";
import type { CatalogMission } from "../firebase/missions/mapMission";

export type HostSessionAuthState = HostAuthState | { status: "unconfigured" };

export type HostLiveGameState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; game: Game | null }
  | { status: "error"; message: string };

export function useHostLive() {
  const { hostLive } = useAppServices();
  const [auth, setAuth] = useState<HostSessionAuthState>(() =>
    hostLive ? { status: "loading" } : { status: "unconfigured" }
  );
  const [gameId, setGameId] = useState<string | null>(null);
  const [loadedForUid, setLoadedForUid] = useState<string | null>(null);
  const [game, setGame] = useState<Game | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [catalog, setCatalog] = useState<CatalogMission[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [accusations, setAccusations] = useState<Accusation[]>([]);
  const [activityLog, setActivityLog] = useState<ActivityLogEntry[]>([]);
  const [busy, setBusy] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  useEffect(() => {
    if (!hostLive) {
      return;
    }
    return hostLive.subscribeHostAuth((next) => {
      setAuth(next);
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

  useEffect(() => {
    if (!gameId || !hostLive) {
      return;
    }

    return hostLive.subscribeGame(gameId, (next) => {
      setGame(next);
      setLoadError(null);
    });
  }, [gameId, hostLive]);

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
      gameState.game.phase === "InProgress" ||
      gameState.game.phase === "Reveal" ||
      gameState.game.phase === "Results")
      ? gameState.game.id
      : null;

  const playGameId = gameState.status === "ready" && gameState.game?.phase === "InProgress" ? gameState.game.id : null;

  const activityLogGameId =
    gameState.status === "ready" &&
    gameState.game &&
    (gameState.game.phase === "InProgress" || gameState.game.phase === "Reveal" || gameState.game.phase === "Results")
      ? gameState.game.id
      : null;

  useEffect(() => {
    if (!trackedGameId || !hostLive) {
      return;
    }
    return hostLive.subscribePlayers(trackedGameId, setPlayers);
  }, [hostLive, trackedGameId]);

  useEffect(() => {
    if (!playGameId || !hostLive) {
      return;
    }
    return hostLive.subscribeCatalog(playGameId, setCatalog);
  }, [hostLive, playGameId]);

  useEffect(() => {
    if (!playGameId || !hostLive) {
      return;
    }
    return hostLive.subscribeSubmissions(playGameId, setSubmissions);
  }, [hostLive, playGameId]);

  useEffect(() => {
    if (!playGameId || !hostLive) {
      return;
    }
    return hostLive.subscribeAccusations(playGameId, setAccusations);
  }, [hostLive, playGameId]);

  useEffect(() => {
    if (!activityLogGameId || !hostLive) {
      return;
    }
    return hostLive.subscribeActivityLog(activityLogGameId, setActivityLog);
  }, [activityLogGameId, hostLive]);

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
    async <T>(actionKey: string, command: () => Promise<T>): Promise<T> => {
      if (!hostLive) {
        throw new Error("Host service is not configured");
      }
      setBusy(true);
      setBusyAction(actionKey);
      try {
        return await command();
      } finally {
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

  const createGame = useCallback(
    async (hostUid: string) => {
      const created = await runLiveCommand("create", () => hostLive!.createGame(hostUid));
      setActiveGame(created);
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

  const startGame = useCallback(
    (currentGame: Game) => runLiveCommand("start", () => hostLive!.startGame(currentGame)),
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

  return {
    auth,
    gameState,
    players: trackedGameId ? players : [],
    catalog: playGameId ? catalog : [],
    submissions: playGameId ? submissions : [],
    accusations: playGameId ? accusations : [],
    activityLog: activityLogGameId ? activityLog : [],
    busy,
    busyAction,
    setActiveGame,
    signOut,
    createGame,
    saveAndOpenLobby,
    startGame,
    kickPlayer,
    reissuePlayer,
    approveSubmission,
    rejectSubmission,
    pauseGame,
    resumeGame,
    adjustScore,
    endInProgress,
  };
}

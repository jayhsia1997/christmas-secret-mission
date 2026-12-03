import { useCallback, useEffect, useState } from "react";
import type { Game, Prize, PrizeRecipient } from "../domain/game/types";
import { firebaseInit } from "../firebase/client";
import {
  adjustHostPlayerScore,
  configureHostAccusationRewards,
  configureHostPrizes,
  createHostGame,
  endHostInProgress,
  findGameForHost,
  openHostLobby,
  pauseHostGame,
  resumeHostGame,
  showHostResults,
  startHostGame,
  subscribeHostGame,
} from "../firebase/games/repository";

export type HostGameState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; game: Game | null }
  | { status: "error"; message: string };

export function useHostGame(hostUid: string | null, options?: { subscribe?: boolean }) {
  const shouldSubscribe = options?.subscribe ?? true;
  const [gameId, setGameId] = useState<string | null>(null);
  const [loadedForUid, setLoadedForUid] = useState<string | null>(null);
  const [game, setGame] = useState<Game | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!shouldSubscribe || !hostUid || !firebaseInit.ok) {
      return;
    }

    let cancelled = false;

    void findGameForHost(firebaseInit.clients.db, hostUid)
      .then((found) => {
        if (cancelled) {
          return;
        }
        setGameId(found?.id ?? null);
        setGame(found);
        setError(null);
        setLoadedForUid(hostUid);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : String(err));
          setLoadedForUid(hostUid);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [hostUid, shouldSubscribe]);

  useEffect(() => {
    if (!shouldSubscribe || !gameId || !firebaseInit.ok) {
      return;
    }

    return subscribeHostGame(firebaseInit.clients.db, gameId, (next) => {
      setGame(next);
      setError(null);
    });
  }, [gameId, shouldSubscribe]);

  const state: HostGameState = !hostUid
    ? { status: "idle" }
    : error
      ? { status: "error", message: error }
      : loadedForUid !== hostUid
        ? { status: "loading" }
        : { status: "ready", game };

  const createGame = useCallback(async () => {
    if (!hostUid || !firebaseInit.ok) {
      throw new Error("Host is not signed in");
    }

    setBusy(true);
    try {
      const created = await createHostGame(firebaseInit.clients.db, { hostUid });
      setGameId(created.id);
      setGame(created);
      setError(null);
      setLoadedForUid(hostUid);
      return created;
    } finally {
      setBusy(false);
    }
  }, [hostUid]);

  const savePrizes = useCallback(
    async (prizes: Prize[], currentGame = game) => {
      if (!firebaseInit.ok || !currentGame) {
        throw new Error("Game is not ready");
      }

      setBusy(true);
      try {
        return await configureHostPrizes(firebaseInit.clients.db, currentGame, prizes);
      } finally {
        setBusy(false);
      }
    },
    [game]
  );

  const saveAccusationRewards = useCallback(
    async (
      input: {
        successPoints: number;
        failurePoints: number;
        accusationLimit: number;
      },
      currentGame = game
    ) => {
      if (!firebaseInit.ok || !currentGame) {
        throw new Error("Game is not ready");
      }

      setBusy(true);
      try {
        return await configureHostAccusationRewards(firebaseInit.clients.db, currentGame, input);
      } finally {
        setBusy(false);
      }
    },
    [game]
  );

  const openLobby = useCallback(
    async (currentGame = game) => {
      if (!firebaseInit.ok || !currentGame) {
        throw new Error("Game is not ready");
      }

      setBusy(true);
      try {
        return await openHostLobby(firebaseInit.clients.db, currentGame);
      } finally {
        setBusy(false);
      }
    },
    [game]
  );

  const startGame = useCallback(
    async (currentGame = game) => {
      if (!firebaseInit.ok || !currentGame) {
        throw new Error("Game is not ready");
      }

      setBusy(true);
      try {
        return await startHostGame(firebaseInit.clients.db, currentGame);
      } finally {
        setBusy(false);
      }
    },
    [game]
  );

  const pauseGame = useCallback(
    async (currentGame = game) => {
      if (!firebaseInit.ok || !currentGame) {
        throw new Error("Game is not ready");
      }

      setBusy(true);
      try {
        return await pauseHostGame(firebaseInit.clients.db, currentGame);
      } finally {
        setBusy(false);
      }
    },
    [game]
  );

  const resumeGame = useCallback(
    async (currentGame = game) => {
      if (!firebaseInit.ok || !currentGame) {
        throw new Error("Game is not ready");
      }

      setBusy(true);
      try {
        return await resumeHostGame(firebaseInit.clients.db, currentGame);
      } finally {
        setBusy(false);
      }
    },
    [game]
  );

  const adjustScore = useCallback(async (currentGame: Game, playerId: string, delta: number) => {
    if (!firebaseInit.ok) {
      throw new Error("Game is not ready");
    }

    setBusy(true);
    try {
      return await adjustHostPlayerScore(firebaseInit.clients.db, currentGame, {
        playerId,
        delta,
      });
    } finally {
      setBusy(false);
    }
  }, []);

  const endInProgress = useCallback(async (currentGame: Game, bulkDismissPending: boolean) => {
    if (!firebaseInit.ok) {
      throw new Error("Game is not ready");
    }

    setBusy(true);
    try {
      return await endHostInProgress(firebaseInit.clients.db, currentGame, {
        bulkDismissPending,
      });
    } finally {
      setBusy(false);
    }
  }, []);

  const showResults = useCallback(async (currentGame: Game, recipients?: PrizeRecipient[]) => {
    if (!firebaseInit.ok) {
      throw new Error("Game is not ready");
    }

    setBusy(true);
    try {
      return await showHostResults(firebaseInit.clients.db, currentGame, recipients);
    } finally {
      setBusy(false);
    }
  }, []);

  return {
    state,
    busy,
    createGame,
    savePrizes,
    saveAccusationRewards,
    openLobby,
    startGame,
    pauseGame,
    resumeGame,
    adjustScore,
    endInProgress,
    showResults,
  };
}

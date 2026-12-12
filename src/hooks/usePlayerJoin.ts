import { useCallback, useEffect, useMemo, useState } from "react";
import { findPlayerByUid } from "../domain/game/applyPlayerCommand";
import type { Game, Player } from "../domain/game/types";
import { useAppServices } from "../app/services";

export type PlayerJoinErrorCode = "codeRequired" | "codeNotFound" | "lobbyClosed" | "gameCancelled" | "unknown";

export type PlayerJoinState =
  | { status: "unconfigured" }
  | { status: "needCode" }
  | { status: "loading" }
  | { status: "error"; code: PlayerJoinErrorCode }
  | { status: "needProfile"; game: Game; uid: string }
  | {
      status: "inLobby";
      game: Game;
      uid: string;
      self: Player;
      players: Player[];
    }
  | {
      status: "inMissionCheck";
      game: Game;
      uid: string;
      self: Player;
      players: Player[];
    }
  | {
      status: "inProgress";
      game: Game;
      uid: string;
      self: Player;
      players: Player[];
    }
  | {
      status: "inReveal";
      game: Game;
      uid: string;
      self: Player;
      players: Player[];
    }
  | {
      status: "inResults";
      game: Game;
      uid: string;
      self: Player;
      players: Player[];
    }
  | {
      status: "cancelled";
      game: Game;
      uid: string;
      self: Player | null;
    }
  | {
      status: "unavailable";
      gameCode: string;
    }
  | { status: "notJoinable"; code: PlayerJoinErrorCode };

function normalizeCode(value: string): string {
  return value.trim().toUpperCase();
}

type ResolvedJoin = {
  code: string;
  uid: string;
  gameId: string;
  game: Game | null;
  error: PlayerJoinErrorCode | null;
};

export function usePlayerJoin(initialCode: string | null) {
  const gateway = useAppServices().playerJoin;
  const normalizedInitial = initialCode ? normalizeCode(initialCode) : null;
  const [codeInput, setCodeInput] = useState(normalizedInitial ?? "");
  const [submittedCode, setSubmittedCode] = useState<string | null>(null);
  const [lookupAttempt, setLookupAttempt] = useState(0);
  const activeCode = submittedCode ?? normalizedInitial;

  const [resolved, setResolved] = useState<ResolvedJoin | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [liveGame, setLiveGame] = useState<Game | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!gateway || !activeCode) {
      return;
    }

    let cancelled = false;

    void (async () => {
      try {
        const uid = await gateway.ensureUser();
        if (cancelled) {
          return;
        }

        const lookup = await gateway.lookupGameByCode(activeCode);
        if (cancelled) {
          return;
        }
        if (!lookup) {
          setResolved({
            code: activeCode,
            uid,
            gameId: "",
            game: null,
            error: "codeNotFound",
          });
          return;
        }

        const openGame = await gateway.getOpenGame(lookup.gameId);
        if (cancelled) {
          return;
        }

        if (!openGame) {
          setResolved({
            code: activeCode,
            uid,
            gameId: lookup.gameId,
            game: null,
            error: "lobbyClosed",
          });
          setLiveGame(undefined);
          return;
        }

        if (openGame.phase !== "Lobby") {
          const seat = await gateway.findSeatForUid(lookup.gameId, uid);
          if (cancelled) {
            return;
          }
          if (!seat) {
            setResolved({
              code: activeCode,
              uid,
              gameId: lookup.gameId,
              game: null,
              error: openGame.phase === "Cancelled" ? "gameCancelled" : "lobbyClosed",
            });
            setLiveGame(undefined);
            return;
          }
        }

        setResolved({
          code: activeCode,
          uid,
          gameId: lookup.gameId,
          game: openGame,
          error: null,
        });
        setLiveGame(openGame);
      } catch {
        if (!cancelled) {
          setResolved({
            code: activeCode,
            uid: "",
            gameId: "",
            game: null,
            error: "unknown",
          });
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [activeCode, gateway, lookupAttempt]);

  const gameId = resolved?.code === activeCode && !resolved.error ? resolved.gameId : null;

  useEffect(() => {
    if (!gameId || !gateway) {
      return;
    }

    const unsubGame = gateway.subscribeGame(gameId, (next) => {
      setLiveGame(next);
    });
    const unsubPlayers = gateway.subscribePlayers(gameId, (next) => {
      setPlayers(next);
    });

    return () => {
      unsubGame();
      unsubPlayers();
      setLiveGame(undefined);
    };
  }, [gameId, gateway]);

  const submitCode = useCallback((rawCode: string) => {
    const next = normalizeCode(rawCode);
    if (!next) {
      setResolved({
        code: "",
        uid: "",
        gameId: "",
        game: null,
        error: "codeRequired",
      });
      return null;
    }
    setCodeInput(next);
    setSubmittedCode(next);
    setLookupAttempt((attempt) => attempt + 1);
    setResolved(null);
    setLiveGame(undefined);
    setPlayers([]);
    return next;
  }, []);

  const clearCode = useCallback(() => {
    setCodeInput("");
    setSubmittedCode(null);
    setResolved(null);
    setLiveGame(undefined);
    setPlayers([]);
  }, []);

  const gameUnavailableFromSub = Boolean(gameId) && liveGame === null;
  const game = gameUnavailableFromSub ? null : (liveGame ?? (resolved?.code === activeCode ? resolved.game : null));
  const uid = resolved?.code === activeCode ? resolved.uid : null;
  const resolveError = resolved?.code === activeCode ? resolved.error : null;
  const isDirectLink = Boolean(normalizedInitial) && submittedCode === null;

  const joinWithProfile = useCallback(
    async (input: { nickname: string; avatarId: string }) => {
      if (!gateway || !game || !uid) {
        throw new Error("Join is not ready");
      }

      setBusy(true);
      try {
        const joined = await gateway.joinOrClaimPlayer(game, {
          uid,
          nickname: input.nickname,
          avatarId: input.avatarId,
        });
        // Don't wait for the players subscription — enter Lobby immediately.
        setPlayers((prev) => {
          const without = prev.filter((player) => player.id !== joined.id);
          return [...without, joined];
        });
        return joined;
      } finally {
        setBusy(false);
      }
    },
    [game, gateway, uid]
  );

  const switchPlayer = useCallback(async () => {
    if (!gateway || !activeCode) {
      throw new Error("Join is not ready");
    }

    setBusy(true);
    try {
      const uid = await gateway.switchUser();
      const nextGameId = game?.id ?? gameId;
      if (!nextGameId || !game) {
        throw new Error("Join is not ready");
      }
      setResolved({
        code: activeCode,
        uid,
        gameId: nextGameId,
        game,
        error: null,
      });
    } finally {
      setBusy(false);
    }
  }, [activeCode, game, gameId, gateway]);

  const self = useMemo(() => {
    if (!uid) {
      return undefined;
    }
    return findPlayerByUid(players, uid);
  }, [players, uid]);

  const state: PlayerJoinState = !gateway
    ? { status: "unconfigured" }
    : !activeCode
      ? resolveError === "codeRequired"
        ? { status: "error", code: "codeRequired" }
        : { status: "needCode" }
      : !resolved || resolved.code !== activeCode
        ? { status: "loading" }
        : gameUnavailableFromSub || (resolveError === "codeNotFound" && isDirectLink)
          ? { status: "unavailable", gameCode: activeCode }
          : resolveError && !game
            ? resolveError === "lobbyClosed" || resolveError === "gameCancelled"
              ? { status: "notJoinable", code: resolveError }
              : { status: "error", code: resolveError }
            : !uid
              ? { status: "loading" }
              : game?.phase === "Cancelled"
                ? { status: "cancelled", game, uid, self: self ?? null }
                : game && self
                  ? game.phase === "Lobby"
                    ? { status: "inLobby", game, uid, self, players }
                    : game.phase === "MissionCheck"
                      ? { status: "inMissionCheck", game, uid, self, players }
                      : game.phase === "InProgress"
                        ? { status: "inProgress", game, uid, self, players }
                        : game.phase === "Reveal"
                          ? { status: "inReveal", game, uid, self, players }
                          : game.phase === "Results" || game.phase === "Archived"
                            ? { status: "inResults", game, uid, self, players }
                            : { status: "notJoinable", code: "lobbyClosed" }
                  : game
                    ? game.phase === "Lobby"
                      ? { status: "needProfile", game, uid }
                      : { status: "notJoinable", code: "lobbyClosed" }
                    : { status: "loading" };

  return {
    state,
    codeInput,
    setCodeInput,
    submitCode,
    clearCode,
    joinWithProfile,
    switchPlayer,
    busy,
  };
}

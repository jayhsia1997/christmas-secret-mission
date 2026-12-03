import { useCallback, useEffect, useMemo, useState } from "react";
import { findPlayerByUid } from "../domain/game/applyPlayerCommand";
import type { Game, Player } from "../domain/game/types";
import { ensureAnonymousUser, switchAnonymousUser } from "../firebase/auth/anonymous";
import { firebaseInit } from "../firebase/client";
import {
  findSeatForUid,
  getOpenGame,
  joinOrClaimPlayer,
  lookupGameByCode,
  subscribeJoinableGame,
  subscribePlayers,
} from "../firebase/players/repository";

export type PlayerJoinErrorCode = "codeRequired" | "codeNotFound" | "lobbyClosed" | "unknown";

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
  const normalizedInitial = initialCode ? normalizeCode(initialCode) : null;
  const [codeInput, setCodeInput] = useState(normalizedInitial ?? "");
  const [submittedCode, setSubmittedCode] = useState<string | null>(null);
  const activeCode = submittedCode ?? normalizedInitial;

  const [resolved, setResolved] = useState<ResolvedJoin | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [liveGame, setLiveGame] = useState<Game | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!firebaseInit.ok || !activeCode) {
      return;
    }

    let cancelled = false;

    void (async () => {
      try {
        const user = await ensureAnonymousUser(firebaseInit.clients.auth);
        if (cancelled) {
          return;
        }

        const lookup = await lookupGameByCode(firebaseInit.clients.db, activeCode);
        if (cancelled) {
          return;
        }
        if (!lookup) {
          setResolved({
            code: activeCode,
            uid: user.uid,
            gameId: "",
            game: null,
            error: "codeNotFound",
          });
          return;
        }

        const openGame = await getOpenGame(firebaseInit.clients.db, lookup.gameId);
        if (cancelled) {
          return;
        }

        if (!openGame) {
          setResolved({
            code: activeCode,
            uid: user.uid,
            gameId: lookup.gameId,
            game: null,
            error: "lobbyClosed",
          });
          setLiveGame(null);
          return;
        }

        if (openGame.phase !== "Lobby") {
          const seat = await findSeatForUid(firebaseInit.clients.db, lookup.gameId, user.uid);
          if (cancelled) {
            return;
          }
          if (!seat) {
            setResolved({
              code: activeCode,
              uid: user.uid,
              gameId: lookup.gameId,
              game: null,
              error: "lobbyClosed",
            });
            setLiveGame(null);
            return;
          }
        }

        setResolved({
          code: activeCode,
          uid: user.uid,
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
  }, [activeCode]);

  const gameId = resolved?.code === activeCode ? resolved.gameId : null;

  useEffect(() => {
    if (!gameId || !firebaseInit.ok) {
      return;
    }

    const unsubGame = subscribeJoinableGame(firebaseInit.clients.db, gameId, (next) => {
      setLiveGame(next);
    });
    const unsubPlayers = subscribePlayers(firebaseInit.clients.db, gameId, (next) => {
      setPlayers(next);
    });

    return () => {
      unsubGame();
      unsubPlayers();
    };
  }, [gameId]);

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
    setResolved(null);
    setLiveGame(null);
    setPlayers([]);
    return next;
  }, []);

  const game = liveGame ?? (resolved?.code === activeCode ? resolved.game : null);
  const uid = resolved?.code === activeCode ? resolved.uid : null;
  const resolveError = resolved?.code === activeCode ? resolved.error : null;

  const joinWithProfile = useCallback(
    async (input: { nickname: string; avatarId: string }) => {
      if (!firebaseInit.ok || !game || !uid) {
        throw new Error("Join is not ready");
      }

      setBusy(true);
      try {
        const joined = await joinOrClaimPlayer(firebaseInit.clients.db, game, {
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
    [game, uid],
  );

  const switchPlayer = useCallback(async () => {
    if (!firebaseInit.ok || !activeCode) {
      throw new Error("Join is not ready");
    }

    setBusy(true);
    try {
      const user = await switchAnonymousUser(firebaseInit.clients.auth);
      const nextGameId = game?.id ?? gameId;
      if (!nextGameId || !game) {
        throw new Error("Join is not ready");
      }
      setPlayers([]);
      setResolved({
        code: activeCode,
        uid: user.uid,
        gameId: nextGameId,
        game,
        error: null,
      });
      setLiveGame(game);
    } finally {
      setBusy(false);
    }
  }, [activeCode, game, gameId]);

  const self = useMemo(() => {
    if (!uid) {
      return undefined;
    }
    return findPlayerByUid(players, uid);
  }, [players, uid]);

  const state: PlayerJoinState = !firebaseInit.ok
    ? { status: "unconfigured" }
    : !activeCode
      ? resolveError === "codeRequired"
        ? { status: "error", code: "codeRequired" }
        : { status: "needCode" }
      : !resolved || resolved.code !== activeCode || !uid
        ? { status: "loading" }
        : resolveError && !game
          ? resolveError === "lobbyClosed"
            ? { status: "notJoinable", code: resolveError }
            : { status: "error", code: resolveError }
          : game && self
            ? game.phase === "Lobby"
              ? { status: "inLobby", game, uid, self, players }
              : game.phase === "InProgress"
                ? { status: "inProgress", game, uid, self, players }
                : game.phase === "Reveal"
                  ? { status: "inReveal", game, uid, self, players }
                  : game.phase === "Results"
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
    joinWithProfile,
    switchPlayer,
    busy,
  };
}

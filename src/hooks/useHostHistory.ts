import { useCallback, useEffect, useRef, useState } from "react";
import { useAppServices, type HistoryGameDetail } from "../app/services";
import type { Game } from "../domain/game/types";

export type HostHistoryListState =
  | { status: "idle"; games: Game[] }
  | { status: "loading"; games: Game[] }
  | { status: "ready"; games: Game[] }
  | { status: "error"; games: Game[]; message: string };

export type HostHistoryDetailState =
  | { status: "idle" }
  | { status: "loading"; gameId: string }
  | { status: "ready"; gameId: string; detail: HistoryGameDetail }
  | { status: "notFound"; gameId: string }
  | { status: "error"; gameId: string; message: string };

export function useHostHistory(hostUid: string | null) {
  const { hostLive } = useAppServices();
  const [listState, setListState] = useState<HostHistoryListState>({ status: "idle", games: [] });
  const [detailState, setDetailState] = useState<HostHistoryDetailState>({ status: "idle" });
  const [deletingGameId, setDeletingGameId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const listReqId = useRef(0);
  const detailReqId = useRef(0);
  const deletingRef = useRef(false);

  useEffect(() => {
    listReqId.current += 1;
    detailReqId.current += 1;
    deletingRef.current = false;
    setListState({ status: "idle", games: [] });
    setDetailState({ status: "idle" });
    setDeletingGameId(null);
    setDeleteError(null);
  }, [hostUid]);

  const loadHistory = useCallback(async () => {
    if (!hostLive || !hostUid) {
      return;
    }
    const reqId = ++listReqId.current;
    setListState((prev) => ({ status: "loading", games: prev.games }));
    try {
      const games = await hostLive.listHistoryGames(hostUid);
      if (reqId !== listReqId.current) {
        return;
      }
      setListState({ status: "ready", games });
    } catch (error) {
      if (reqId !== listReqId.current) {
        return;
      }
      setListState((prev) => ({
        status: "error",
        games: prev.games,
        message: error instanceof Error ? error.message : String(error),
      }));
    }
  }, [hostLive, hostUid]);

  const openGame = useCallback(
    async (gameId: string) => {
      if (!hostLive || !hostUid) {
        return;
      }
      const reqId = ++detailReqId.current;
      setDetailState({ status: "loading", gameId });
      try {
        const detail = await hostLive.getHistoryGameDetail(hostUid, gameId);
        if (reqId !== detailReqId.current) {
          return;
        }
        if (!detail) {
          setDetailState({ status: "notFound", gameId });
          return;
        }
        setDetailState({ status: "ready", gameId, detail });
      } catch (error) {
        if (reqId !== detailReqId.current) {
          return;
        }
        setDetailState({
          status: "error",
          gameId,
          message: error instanceof Error ? error.message : String(error),
        });
      }
    },
    [hostLive, hostUid]
  );

  const closeDetail = useCallback(() => {
    detailReqId.current += 1;
    setDetailState({ status: "idle" });
  }, []);

  const clearDeleteError = useCallback(() => {
    setDeleteError(null);
  }, []);

  const deleteGame = useCallback(
    async (gameId: string): Promise<boolean> => {
      if (!hostLive || !hostUid || deletingRef.current) {
        return false;
      }
      deletingRef.current = true;
      setDeletingGameId(gameId);
      setDeleteError(null);
      try {
        await hostLive.deleteHistoryGame(hostUid, gameId);
        setListState((prev) => ({
          ...prev,
          games: prev.games.filter((game) => game.id !== gameId),
        }));
        setDetailState((prev) => (prev.status !== "idle" && prev.gameId === gameId ? { status: "idle" } : prev));
        return true;
      } catch (error) {
        setDeleteError(error instanceof Error ? error.message : String(error));
        return false;
      } finally {
        deletingRef.current = false;
        setDeletingGameId(null);
      }
    },
    [hostLive, hostUid]
  );

  return {
    listState,
    detailState,
    deletingGameId,
    deleteError,
    loadHistory,
    openGame,
    closeDetail,
    deleteGame,
    clearDeleteError,
  };
}

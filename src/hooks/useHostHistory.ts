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
  const listReqId = useRef(0);
  const detailReqId = useRef(0);

  useEffect(() => {
    listReqId.current += 1;
    detailReqId.current += 1;
    setListState({ status: "idle", games: [] });
    setDetailState({ status: "idle" });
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

  return {
    listState,
    detailState,
    loadHistory,
    openGame,
    closeDetail,
  };
}

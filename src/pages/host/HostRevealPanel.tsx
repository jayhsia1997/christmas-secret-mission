import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { defaultPrizeRecipients } from "../../domain/game/defaultPrizeRecipients";
import { rankPlayers } from "../../domain/game/rankPlayers";
import type { ActivityLogEntry, Game, GameMission, Player, PrizeRecipient } from "../../domain/game/types";
import { RevealMissionList, RevealResultsHero, RevealResultsLeaderboard } from "../shared/RevealResultsChrome";
import { HostActivityLogList } from "./HostActivityLogList";

type Props = {
  game: Game;
  players: Player[];
  missions: GameMission[];
  activityLog: ActivityLogEntry[];
  busy: boolean;
  onShowResults: (recipients: PrizeRecipient[]) => Promise<void>;
};

export function HostRevealPanel({ game, players, missions, activityLog, busy, onShowResults }: Props) {
  const { t } = useTranslation();
  const defaults = useMemo(() => defaultPrizeRecipients(players), [players]);
  const [overrideDraft, setOverrideDraft] = useState<PrizeRecipient[] | null>(null);
  const draft = overrideDraft ?? game.prizeRecipients ?? defaults;
  const ranked = useMemo(() => rankPlayers(players), [players]);
  const playersById = useMemo(() => new Map(players.map((player) => [player.id, player])), [players]);
  const assignablePrizes = useMemo(
    () => game.prizes.filter((prize) => prize.rank <= Math.min(3, Math.max(players.length, 0))),
    [game.prizes, players.length]
  );

  function setRecipient(rank: 1 | 2 | 3, playerId: string) {
    setOverrideDraft((current) => {
      const base = current ?? game.prizeRecipients ?? defaults;
      const next = base.filter((item) => item.rank !== rank);
      if (!playerId) {
        return next;
      }
      return [...next, { rank, playerId }].sort((a, b) => a.rank - b.rank);
    });
  }

  const canShowResults =
    !busy &&
    players.length > 0 &&
    draft.length === assignablePrizes.length &&
    !draft.some((item) => !item.playerId) &&
    new Set(draft.map((item) => item.playerId)).size === draft.length;

  return (
    <div className="flex flex-col pb-24">
      <RevealResultsHero
        phaseLabel={t("host.reveal.phaseLabel")}
        title={t("host.reveal.title")}
        intro={t("host.reveal.intro")}
        gameCode={game.gameCode}
      />

      <div className="flex flex-col gap-8 pt-5">
        <RevealResultsLeaderboard players={ranked} title={t("host.reveal.scoresTitle")} />

        <RevealMissionList
          missions={missions}
          playersById={playersById}
          title={t("host.reveal.missionsTitle", { count: missions.length })}
          playersCountLabel={t("host.reveal.playersCount", { count: players.length })}
          loadingLabel={t("host.reveal.missionsLoading")}
          voidedLabel={t("host.reveal.voided")}
          holderMissingLabel={t("host.reveal.holderMissing")}
          metaLabel={(mission) =>
            t("host.reveal.missionMeta", {
              difficulty: t(`host.play.difficulty.${mission.difficulty}`),
              points: mission.points,
            })
          }
        />

        <HostActivityLogList entries={activityLog} playersById={playersById} />

        <section className="flex flex-col gap-3">
          <h3 className="font-[family-name:var(--font-display)] text-2xl text-[var(--on-surface)]">
            {t("host.reveal.prizesTitle")}
          </h3>
          <p className="text-sm text-[var(--on-surface-variant)]">{t("host.reveal.prizesHint")}</p>
          <ul className="flex flex-col gap-3">
            {assignablePrizes.map((prize) => {
              const recipientId = draft.find((item) => item.rank === prize.rank)?.playerId ?? "";
              return (
                <li
                  key={prize.rank}
                  className="rounded-md border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] p-4"
                >
                  <label className="flex flex-col gap-2 text-sm">
                    <span className="font-semibold text-[var(--on-surface)]">
                      {t("host.reveal.prizeRank", { rank: prize.rank, name: prize.name })}
                    </span>
                    {prize.description ? (
                      <span className="text-[var(--on-surface-variant)]">{prize.description}</span>
                    ) : null}
                    <select
                      value={recipientId}
                      disabled={busy || players.length === 0}
                      onChange={(event) => setRecipient(prize.rank, event.target.value)}
                      className="rounded border border-[var(--outline-variant)] bg-[var(--surface-container-low)] px-3 py-2 text-[var(--on-surface)] outline-none focus:border-[var(--primary)]"
                    >
                      <option value="">{t("host.reveal.pickRecipient")}</option>
                      {players.map((player) => (
                        <option key={player.id} value={player.id}>
                          {player.nickname}
                        </option>
                      ))}
                    </select>
                  </label>
                </li>
              );
            })}
          </ul>
        </section>
      </div>

      <div className="fixed bottom-0 left-0 right-0 z-10 border-t border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] px-[var(--page-margin)] py-3">
        <div className="mx-auto w-full max-w-md">
          <button
            type="button"
            disabled={!canShowResults}
            onClick={() => void onShowResults(draft)}
            className="inline-flex w-full items-center justify-center rounded bg-[var(--primary)] px-4 py-3 text-sm font-semibold text-[var(--on-primary)] disabled:opacity-60"
          >
            {busy ? t("host.reveal.showing") : t("host.reveal.showResults")}
          </button>
        </div>
      </div>
    </div>
  );
}

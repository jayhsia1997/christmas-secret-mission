import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { AvatarBadge } from "../../components/AvatarBadge";
import { defaultPrizeRecipients } from "../../domain/game/defaultPrizeRecipients";
import { rankPlayers } from "../../domain/game/rankPlayers";
import type { Game, GameMission, Player, PrizeRecipient } from "../../domain/game/types";
import { missionDescription } from "../../domain/missionBank/missionDescription";
import type { AppLocale } from "../../i18n/resolveLocale";
import { isAppLocale } from "../../i18n/resolveLocale";

type Props = {
  game: Game;
  players: Player[];
  missions: GameMission[];
  busy: boolean;
  onShowResults: (recipients: PrizeRecipient[]) => Promise<void>;
};

const DIFFICULTY_ORDER = ["Easy", "Medium", "Hard"] as const;

export function HostRevealPanel({ game, players, missions, busy, onShowResults }: Props) {
  const { t, i18n } = useTranslation();
  const locale: AppLocale = isAppLocale(i18n.language) ? i18n.language : "en";
  const defaults = useMemo(() => defaultPrizeRecipients(players), [players]);
  const [overrideDraft, setOverrideDraft] = useState<PrizeRecipient[] | null>(null);
  const draft = overrideDraft ?? game.prizeRecipients ?? defaults;
  const ranked = useMemo(() => rankPlayers(players), [players]);
  const playersById = useMemo(() => new Map(players.map((player) => [player.id, player])), [players]);
  const assignablePrizes = useMemo(
    () => game.prizes.filter((prize) => prize.rank <= Math.min(3, Math.max(players.length, 0))),
    [game.prizes, players.length]
  );

  const orderedMissions = useMemo(
    () =>
      [...missions].sort((a, b) => {
        const byDifficulty = DIFFICULTY_ORDER.indexOf(a.difficulty) - DIFFICULTY_ORDER.indexOf(b.difficulty);
        if (byDifficulty !== 0) {
          return byDifficulty;
        }
        return a.id.localeCompare(b.id);
      }),
    [missions]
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

  return (
    <div className="flex flex-col gap-5">
      <div>
        <p className="text-sm font-medium text-[var(--accent)]">{t("host.reveal.phaseLabel")}</p>
        <h2 className="mt-1 font-[family-name:var(--font-display)] text-2xl text-[var(--ink)]">
          {t("host.reveal.title")}
        </h2>
        <p className="mt-2 text-sm text-[var(--muted)]">{t("host.reveal.intro")}</p>
      </div>

      <section className="flex flex-col gap-3">
        <h3 className="text-sm font-semibold text-[var(--ink)]">
          {t("host.reveal.missionsTitle", { count: orderedMissions.length })}
        </h3>
        {orderedMissions.length === 0 ? (
          <p className="text-sm text-[var(--muted)]">{t("host.reveal.missionsLoading")}</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {orderedMissions.map((mission) => {
              const holder = playersById.get(mission.holderPlayerId);
              return (
                <li
                  key={mission.id}
                  className="rounded-lg border border-[var(--line)] bg-[var(--bg-elevated)] px-3 py-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-medium uppercase tracking-wide text-[var(--muted)]">
                      {t(`host.play.difficulty.${mission.difficulty}`)} · {mission.points}
                    </p>
                    {mission.voided ? <span className="text-xs text-red-300">{t("host.reveal.voided")}</span> : null}
                  </div>
                  <p className="mt-1 text-sm text-[var(--ink)]">{missionDescription(mission, locale)}</p>
                  <div className="mt-2 flex items-center gap-2 text-sm text-[var(--muted)]">
                    {holder ? <AvatarBadge avatarId={holder.avatarId} size="sm" /> : null}
                    <span>{holder?.nickname ?? t("host.reveal.holderMissing")}</span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h3 className="text-sm font-semibold text-[var(--ink)]">{t("host.reveal.scoresTitle")}</h3>
        <ol className="flex flex-col gap-2">
          {ranked.map((player, index) => (
            <li key={player.id} className="flex items-center justify-between gap-3 text-sm">
              <span className="flex items-center gap-2 text-[var(--ink)]">
                <span className="w-5 tabular-nums text-[var(--muted)]">{index + 1}</span>
                <AvatarBadge avatarId={player.avatarId} size="sm" />
                {player.nickname}
              </span>
              <span className="tabular-nums text-[var(--ink)]">{player.score}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="flex flex-col gap-3">
        <h3 className="text-sm font-semibold text-[var(--ink)]">{t("host.reveal.prizesTitle")}</h3>
        <p className="text-sm text-[var(--muted)]">{t("host.reveal.prizesHint")}</p>
        <ul className="flex flex-col gap-3">
          {assignablePrizes.map((prize) => {
            const recipientId = draft.find((item) => item.rank === prize.rank)?.playerId ?? "";
            return (
              <li key={prize.rank} className="rounded-lg border border-[var(--line)] bg-[var(--bg-elevated)] px-3 py-3">
                <label className="flex flex-col gap-2 text-sm">
                  <span className="font-medium text-[var(--ink)]">
                    {t("host.reveal.prizeRank", { rank: prize.rank, name: prize.name })}
                  </span>
                  {prize.description ? <span className="text-[var(--muted)]">{prize.description}</span> : null}
                  <select
                    value={recipientId}
                    disabled={busy || players.length === 0}
                    onChange={(event) => setRecipient(prize.rank, event.target.value)}
                    className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-[var(--ink)]"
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

      <button
        type="button"
        disabled={
          busy ||
          players.length === 0 ||
          draft.length !== assignablePrizes.length ||
          draft.some((item) => !item.playerId) ||
          new Set(draft.map((item) => item.playerId)).size !== draft.length
        }
        onClick={() => void onShowResults(draft)}
        className="rounded-lg bg-[var(--accent)] px-4 py-3 text-base font-semibold text-[var(--accent-ink)] disabled:opacity-60"
      >
        {busy ? t("host.reveal.showing") : t("host.reveal.showResults")}
      </button>
    </div>
  );
}

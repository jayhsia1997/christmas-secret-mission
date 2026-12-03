import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { AvatarBadge } from "../../components/AvatarBadge";
import type { GameMission, Player } from "../../domain/game/types";
import { missionDescription } from "../../domain/missionBank/missionDescription";
import type { AppLocale } from "../../i18n/resolveLocale";
import { isAppLocale } from "../../i18n/resolveLocale";

type Props = {
  missions: GameMission[];
  players: Player[];
};

const DIFFICULTY_ORDER = ["Easy", "Medium", "Hard"] as const;

export function PlayerRevealView({ missions, players }: Props) {
  const { t, i18n } = useTranslation();
  const locale: AppLocale = isAppLocale(i18n.language) ? i18n.language : "en";
  const playersById = useMemo(() => new Map(players.map((player) => [player.id, player])), [players]);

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

  return (
    <div className="flex flex-col gap-5">
      <div>
        <p className="text-sm font-medium text-[var(--accent)]">{t("player.reveal.phaseLabel")}</p>
        <h2 className="mt-1 font-[family-name:var(--font-display)] text-2xl text-[var(--ink)]">
          {t("player.reveal.title")}
        </h2>
        <p className="mt-2 text-sm text-[var(--muted)]">{t("player.reveal.intro")}</p>
      </div>

      <section className="flex flex-col gap-3">
        <h3 className="text-sm font-semibold text-[var(--ink)]">
          {t("player.reveal.missionsTitle", { count: orderedMissions.length })}
        </h3>
        {orderedMissions.length === 0 ? (
          <p className="text-sm text-[var(--muted)]">{t("player.reveal.missionsLoading")}</p>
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
                      {t(`player.play.difficulty.${mission.difficulty}`)} · {mission.points}
                    </p>
                    {mission.voided ? <span className="text-xs text-red-300">{t("player.reveal.voided")}</span> : null}
                  </div>
                  <p className="mt-1 text-sm text-[var(--ink)]">{missionDescription(mission, locale)}</p>
                  <div className="mt-2 flex items-center gap-2 text-sm text-[var(--muted)]">
                    {holder ? <AvatarBadge avatarId={holder.avatarId} size="sm" /> : null}
                    <span>{holder?.nickname ?? t("player.reveal.holderMissing")}</span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

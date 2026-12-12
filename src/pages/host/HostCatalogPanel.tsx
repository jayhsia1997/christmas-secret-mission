import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "../../components/Icon";
import type { Difficulty } from "../../domain/game/types";
import { missionDescription } from "../../domain/missionBank/missionDescription";
import type { CatalogMission } from "../../firebase/missions/mapMission";
import type { AppLocale } from "../../i18n/resolveLocale";

type Props = {
  missions: CatalogMission[];
  locale: AppLocale;
  /** Host-only holder nicknames keyed by Mission id (Mission Check and In Progress). */
  holdersByMissionId?: Map<string, string>;
};

type DifficultyFilter = "All" | Difficulty;

const DIFFICULTY_BADGE: Record<Difficulty, string> = {
  Easy: "bg-[var(--primary-container)] text-[var(--on-primary-container)]",
  Medium: "bg-[var(--secondary-container)] text-[var(--on-secondary-container)]",
  Hard: "bg-[var(--tertiary-container)] text-[var(--on-tertiary-container)]",
};

export function HostCatalogPanel({ missions, locale, holdersByMissionId }: Props) {
  const { t } = useTranslation();
  const [filter, setFilter] = useState<DifficultyFilter>("All");
  const showHolders = Boolean(holdersByMissionId && holdersByMissionId.size > 0);

  const counts = useMemo(() => {
    const map = { All: missions.length, Easy: 0, Medium: 0, Hard: 0 };
    for (const mission of missions) {
      map[mission.difficulty] += 1;
    }
    return map;
  }, [missions]);

  const filteredMissions = useMemo(
    () => (filter === "All" ? missions : missions.filter((mission) => mission.difficulty === filter)),
    [filter, missions]
  );

  return (
    <section
      aria-label={t("host.play.catalogSectionAria")}
      className="flex h-full flex-col gap-3 rounded-xl border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] p-5"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-col gap-0.5">
          <h2 className="player-entry__section-title flex items-center gap-1.5">
            <Icon name="menu_book" className="text-[18px] text-[var(--primary)]" />
            <span>{t("host.play.catalogTitleCount", { count: missions.length })}</span>
          </h2>
          <p className="player-entry__text text-xs text-[var(--on-surface-variant)]">
            {showHolders ? t("host.play.catalogHintWithHolders") : t("host.play.catalogHint")}
          </p>
        </div>
        <span className="shrink-0 rounded-full bg-[var(--surface-container-low)] px-2 py-0.5 text-[11px] font-semibold text-[var(--on-surface-variant)]">
          {t("host.play.readOnlyBadge")}
        </span>
      </div>

      {missions.length > 0 ? (
        <div
          className="flex flex-wrap items-center gap-1 rounded-lg border border-[var(--outline-variant)] bg-[var(--surface-container-low)] p-1"
          role="group"
          aria-label={t("host.play.catalogFilterAria")}
        >
          {(["All", "Easy", "Medium", "Hard"] as const).map((tier) => {
            const pressed = filter === tier;
            const label =
              tier === "All"
                ? t("host.play.catalogFilterAll", { count: counts.All })
                : `${t(`host.play.difficulty.${tier}`)} (${counts[tier]})`;
            return (
              <button
                key={tier}
                type="button"
                aria-pressed={pressed}
                onClick={() => setFilter(tier)}
                className={`rounded-md border-0 px-2 py-1 text-xs font-semibold transition-colors duration-100 ${
                  pressed
                    ? "bg-[var(--surface-container-lowest)] text-[var(--primary)] shadow-xs"
                    : "bg-transparent text-[var(--on-surface-variant)]"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      ) : null}

      {missions.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[var(--outline-variant)] bg-[var(--surface)] px-4 py-6 text-center">
          <p className="player-entry__text text-sm text-[var(--on-surface-variant)]">{t("host.play.catalogEmpty")}</p>
        </div>
      ) : (
        <ul className="m-0 flex max-h-[24rem] list-none flex-col gap-2 overflow-y-auto p-0">
          {filteredMissions.map((mission) => (
            <li
              key={mission.id}
              className="flex flex-col gap-1.5 rounded-lg border border-[var(--outline-variant)] bg-[var(--surface)] p-3 text-sm text-[var(--on-surface)]"
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${DIFFICULTY_BADGE[mission.difficulty]}`}
                >
                  {t(`host.play.difficulty.${mission.difficulty}`)}
                </span>
                <span className="font-[family-name:var(--font-mono)] text-xs font-semibold text-[var(--primary)] tabular-nums">
                  {t("host.play.pointsValue", { points: mission.points })}
                </span>
              </div>
              {showHolders ? (
                <p className="text-xs font-semibold text-[var(--primary)]">
                  {holdersByMissionId?.get(mission.id) ?? t("host.play.holderMissing")}
                </p>
              ) : null}
              <p className="player-entry__text text-sm leading-relaxed text-[var(--on-surface)]">
                {missionDescription(mission, locale)}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

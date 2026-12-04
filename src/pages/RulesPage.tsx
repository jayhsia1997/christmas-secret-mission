import { useId } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "../components/Icon";
import {
  DEFAULT_ACCUSATION_FAILURE_POINTS,
  DEFAULT_ACCUSATION_LIMIT,
  DEFAULT_ACCUSATION_SUCCESS_POINTS,
} from "../domain/game/types";
import { entryCard, entryLabelSm } from "./player/entryStyles";

const SECTIONS = [
  {
    key: "missions",
    icon: "lock",
    badgeClass: "bg-[var(--tertiary-container)] text-[var(--on-tertiary-container)]",
  },
  {
    key: "submissions",
    icon: "task_alt",
    badgeClass: "bg-[var(--primary-container)] text-[var(--on-primary-container)]",
  },
  {
    key: "accusations",
    icon: "policy",
    badgeClass: "bg-[var(--tertiary-container)] text-[var(--on-tertiary-container)]",
  },
  {
    key: "scoring",
    icon: "leaderboard",
    badgeClass: "bg-[var(--secondary-container)] text-[var(--on-secondary-container)]",
  },
  {
    key: "phases",
    icon: "schedule",
    badgeClass: "bg-[var(--surface-container-low)] text-[var(--primary)]",
  },
] as const;

export function RulesPage() {
  const { t } = useTranslation();
  const scoringHeadingId = useId();

  return (
    <section className="page mx-auto flex w-full max-w-xl flex-col gap-6">
      <header className="flex flex-col gap-2">
        <span className="inline-flex w-fit items-center gap-1 rounded-full bg-[var(--primary-container)] px-3 py-1 text-[var(--on-primary-container)]">
          <Icon name="menu_book" className="text-[14px]" />
          <span className={entryLabelSm}>{t("rules.eyebrow")}</span>
        </span>
        <h1 className="player-entry__title">{t("rules.title")}</h1>
        <p className="player-entry__intro">{t("rules.intro")}</p>
      </header>

      <section aria-labelledby={scoringHeadingId} className="flex flex-col gap-3">
        <h2 id={scoringHeadingId} className="player-entry__section-title">
          {t("rules.scoreboardTitle")}
        </h2>
        <article className={`${entryCard} gap-3`}>
          <p className="player-entry__intro">{t("rules.scoreboardIntro")}</p>
          <dl className="m-0 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3 border-t border-[var(--outline-variant)] pt-3">
              <dt className="text-[14px] leading-[18px] font-semibold text-[var(--on-surface)]">
                {t("rules.missionPointsLabel")}
              </dt>
              <dd className="m-0 shrink-0 font-[family-name:var(--font-mono)] text-[13px] font-semibold text-[var(--primary)] tabular-nums">
                {t("rules.missionPointsValue")}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-[var(--outline-variant)] pt-3">
              <dt className="text-[14px] leading-[18px] font-semibold text-[var(--on-surface)]">
                {t("rules.accusationSuccessLabel")}
              </dt>
              <dd className="m-0 shrink-0 font-[family-name:var(--font-mono)] text-[13px] font-semibold text-[var(--primary)] tabular-nums">
                {t("rules.accusationSuccessValue", { success: DEFAULT_ACCUSATION_SUCCESS_POINTS })}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-[var(--outline-variant)] pt-3">
              <dt className="text-[14px] leading-[18px] font-semibold text-[var(--on-surface)]">
                {t("rules.accusationFailureLabel")}
              </dt>
              <dd className="m-0 shrink-0 font-[family-name:var(--font-mono)] text-[13px] font-semibold text-[var(--error)] tabular-nums">
                {t("rules.accusationFailureValue", { failure: DEFAULT_ACCUSATION_FAILURE_POINTS })}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-[var(--outline-variant)] pt-3">
              <dt className="text-[14px] leading-[18px] font-semibold text-[var(--on-surface)]">
                {t("rules.accusationLimitLabel")}
              </dt>
              <dd className="m-0 shrink-0 font-[family-name:var(--font-mono)] text-[13px] font-semibold text-[var(--on-surface)] tabular-nums">
                {t("rules.accusationLimitValue", { limit: DEFAULT_ACCUSATION_LIMIT })}
              </dd>
            </div>
          </dl>
          <p className="player-entry__intro border-t border-[var(--outline-variant)] pt-3 text-[13px] leading-[19px]">
            {t("rules.scoreboardFootnote")}
          </p>
        </article>
      </section>

      <div className="flex flex-col gap-3">
        {SECTIONS.map(({ key, icon, badgeClass }) => (
          <article key={key} className={`${entryCard} flex-row items-start gap-3`}>
            <span className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${badgeClass}`}>
              <Icon name={icon} className="text-[18px]" />
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <h2 className="player-entry__section-title">{t(`rules.${key}Title`)}</h2>
              <p className="player-entry__intro">{t(`rules.${key}Body`)}</p>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

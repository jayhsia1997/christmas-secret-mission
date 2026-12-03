import { useTranslation } from "react-i18next";
import {
  DEFAULT_ACCUSATION_FAILURE_POINTS,
  DEFAULT_ACCUSATION_LIMIT,
  DEFAULT_ACCUSATION_SUCCESS_POINTS,
} from "../domain/game/types";

const SECTIONS = ["missions", "submissions", "accusations", "scoring", "phases"] as const;

export function RulesPage() {
  const { t } = useTranslation();

  return (
    <section className="page rules-page">
      <header className="mb-6">
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--on-surface-variant)]">
          {t("rules.eyebrow")}
        </p>
        <h1 className="mt-1 font-[family-name:var(--font-display)] text-3xl text-[var(--on-surface)]">
          {t("rules.title")}
        </h1>
        <p className="lede mt-2">{t("rules.intro")}</p>
      </header>

      <article className="rules-scoreboard">
        <h2 className="text-base font-semibold text-[var(--on-surface)]">{t("rules.scoreboardTitle")}</h2>
        <p className="mt-1 text-sm text-[var(--on-surface-variant)]">{t("rules.scoreboardIntro")}</p>
        <dl className="mt-4 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3 border-b border-[var(--outline-variant)] pb-3">
            <dt className="text-sm text-[var(--on-surface)]">{t("rules.missionPointsLabel")}</dt>
            <dd className="font-[family-name:var(--font-mono)] text-sm font-semibold text-[var(--primary)] tabular-nums">
              {t("rules.missionPointsValue")}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-3 border-b border-[var(--outline-variant)] pb-3">
            <dt className="text-sm text-[var(--on-surface)]">{t("rules.accusationSuccessLabel")}</dt>
            <dd className="font-[family-name:var(--font-mono)] text-sm font-semibold text-[var(--primary)] tabular-nums">
              {t("rules.accusationSuccessValue", { success: DEFAULT_ACCUSATION_SUCCESS_POINTS })}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-3 border-b border-[var(--outline-variant)] pb-3">
            <dt className="text-sm text-[var(--on-surface)]">{t("rules.accusationFailureLabel")}</dt>
            <dd className="font-[family-name:var(--font-mono)] text-sm font-semibold text-[var(--tertiary)] tabular-nums">
              {t("rules.accusationFailureValue", { failure: DEFAULT_ACCUSATION_FAILURE_POINTS })}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt className="text-sm text-[var(--on-surface)]">{t("rules.accusationLimitLabel")}</dt>
            <dd className="font-[family-name:var(--font-mono)] text-sm font-semibold text-[var(--on-surface)] tabular-nums">
              {t("rules.accusationLimitValue", { limit: DEFAULT_ACCUSATION_LIMIT })}
            </dd>
          </div>
        </dl>
        <p className="mt-3 text-xs text-[var(--on-surface-variant)]">{t("rules.scoreboardFootnote")}</p>
      </article>

      {SECTIONS.map((section) => (
        <article key={section} className="rules-section">
          <h2>{t(`rules.${section}Title`)}</h2>
          <p>{t(`rules.${section}Body`)}</p>
        </article>
      ))}
    </section>
  );
}

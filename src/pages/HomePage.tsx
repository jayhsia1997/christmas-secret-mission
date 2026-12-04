import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Icon } from "../components/Icon";
import { entryCard, entryLabelSm } from "./player/entryStyles";

export function HomePage() {
  const { t } = useTranslation();

  return (
    <section className="page mx-auto flex w-full max-w-md flex-col gap-6">
      <header className="flex flex-col gap-2">
        <span className="inline-flex w-fit items-center gap-1 rounded-full bg-[var(--primary-container)] px-3 py-1 text-[var(--on-primary-container)]">
          <Icon name="celebration" className="text-[14px]" />
          <span className={entryLabelSm}>{t("home.eyebrow")}</span>
        </span>
        <h1 className="player-entry__title">{t("app.title")}</h1>
        <p className="player-entry__intro">{t("app.tagline")}</p>
      </header>

      <div className="flex flex-col gap-3">
        <article className={entryCard}>
          <div className="flex items-start gap-3">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--primary-container)] text-[var(--on-primary-container)]">
              <Icon name="login" className="text-[20px]" />
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <h2 className="player-entry__section-title">{t("home.playerTitle")}</h2>
              <p className="player-entry__intro">{t("home.playerHint")}</p>
            </div>
          </div>
          <Link to="/player" className="stitch-link-primary">
            <span>{t("home.playerCta")}</span>
            <Icon name="arrow_forward" className="text-[18px]" />
          </Link>
        </article>

        <article className={entryCard}>
          <div className="flex items-start gap-3">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--surface-container-low)] text-[var(--primary)]">
              <Icon name="verified" className="text-[20px]" />
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <h2 className="player-entry__section-title">{t("home.hostTitle")}</h2>
              <p className="player-entry__intro">{t("home.hostHint")}</p>
            </div>
          </div>
          <Link to="/host" className="stitch-link-secondary">
            <span>{t("home.hostCta")}</span>
            <Icon name="arrow_forward" className="text-[18px]" />
          </Link>
        </article>

        <Link to="/rules" className="stitch-link-quiet">
          <span className="flex min-w-0 items-start gap-3">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--surface-container-lowest)] text-[var(--primary)]">
              <Icon name="menu_book" className="text-[18px]" />
            </span>
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="text-[14px] leading-[18px] font-semibold tracking-[0.1px] text-[var(--on-surface)]">
                {t("home.rulesCta")}
              </span>
              <span className="text-[13px] leading-[19px] text-[var(--on-surface-variant)]">{t("home.rulesHint")}</span>
            </span>
          </span>
          <Icon name="arrow_forward" className="shrink-0 text-[18px] text-[var(--primary)]" />
        </Link>
      </div>
    </section>
  );
}

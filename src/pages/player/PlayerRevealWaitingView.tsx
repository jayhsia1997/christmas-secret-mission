import { useTranslation } from "react-i18next";
import { Icon } from "../../components/Icon";
import { entryCard, entryHint, entryLabelSm } from "./entryStyles";

export function PlayerRevealWaitingView() {
  const { t } = useTranslation();

  return (
    <section className={`${entryCard} items-center gap-3 py-8 text-center`}>
      <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-[var(--secondary-container)] text-[var(--on-secondary-container)]">
        <Icon name="lock" className="text-[24px]" />
      </span>
      <span
        className={`inline-flex items-center gap-1 rounded-full bg-[var(--surface-container-low)] px-3 py-1 ${entryLabelSm} text-[var(--on-surface-variant)]`}
      >
        <Icon name="hourglass_top" className="text-[14px]" />
        <span>{t("player.play.revealWaiting.eyebrow")}</span>
      </span>
      <h1 className="player-entry__headline text-balance">{t("player.play.revealWaiting.title")}</h1>
      <p className="player-entry__intro max-w-[30ch]">{t("player.play.revealWaiting.body")}</p>
      <p className={`player-entry__text ${entryHint} max-w-[32ch]`}>{t("player.play.revealWaiting.hint")}</p>
    </section>
  );
}

import { useId } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { Icon } from "../../components/Icon";
import type { Game } from "../../domain/game/types";
import { entryCard, entryLabelSm } from "./entryStyles";

type Props = {
  game: Game | null;
  onClose: () => void;
};

export function PlayerRulesSheet({ game, onClose }: Props) {
  const { t } = useTranslation();
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className={`${entryCard} gap-2`}>
      <div className="flex items-center justify-between gap-2">
        <h2 id={headingId} className="player-entry__section-title">
          {t("player.entry.rules.title")}
        </h2>
        <button
          type="button"
          onClick={onClose}
          className={`border-0 bg-transparent p-0 ${entryLabelSm} text-[var(--primary)]`}
        >
          {t("player.entry.rules.close")}
        </button>
      </div>
      <ul className="m-0 flex list-disc flex-col gap-1 pl-5 text-[14px] leading-[21px] text-[var(--on-surface-variant)]">
        <li>{t("player.entry.rules.missions")}</li>
        {game ? (
          <>
            <li>{t("player.entry.rules.accuseSuccess", { points: game.accusationSuccessPoints })}</li>
            <li>
              {t("player.entry.rules.accuseFailure", {
                points: game.accusationFailurePoints,
                limit: game.accusationLimit,
              })}
            </li>
          </>
        ) : (
          <li>{t("player.entry.rules.accuseGeneric")}</li>
        )}
      </ul>
      {/* Global `a { color: inherit }` outranks utilities, so the wrapper sets the link color. */}
      <span className="self-start text-[var(--primary)]">
        <Link to="/rules" className={`inline-flex items-center gap-1 ${entryLabelSm} no-underline`}>
          <Icon name="menu_book" className="text-[16px]" />
          {t("player.entry.rules.more")}
        </Link>
      </span>
    </section>
  );
}

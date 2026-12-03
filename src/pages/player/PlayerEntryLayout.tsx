import { useId, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "../../components/Icon";
import type { Game } from "../../domain/game/types";
import { PlayerRulesSheet } from "./PlayerRulesSheet";
import { entryLabelSm } from "./entryStyles";

type Props = {
  step: "join" | "lobby";
  /** Joined Player count, shown on the Lobby step once known. */
  lobbyCount: number | null;
  /** Game whose configured rules the rules sheet shows; null before the Game Code resolves. */
  game: Game | null;
  footerAction?: ReactNode;
  children: ReactNode;
};

/** Page-local Stitch header, step indicator, and footer for join + Lobby. Scrolls under the global App Header. */
export function PlayerEntryLayout({ step, lobbyCount, game, footerAction, children }: Props) {
  const { t } = useTranslation();
  const [rulesOpen, setRulesOpen] = useState(false);
  const rulesId = useId();

  const steps = [
    { id: "join", label: t("player.entry.steps.join") },
    {
      id: "lobby",
      label:
        lobbyCount === null ? t("player.entry.steps.lobby") : t("player.entry.steps.lobbyCount", { count: lobbyCount }),
    },
  ] as const;

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--primary-container)] px-3 py-1 text-[var(--on-primary-container)]">
            <Icon name="celebration" className="text-[14px]" />
            <span className={entryLabelSm}>{t("player.entry.chip")}</span>
          </span>
          <button
            type="button"
            aria-label={t("player.entry.rulesButton")}
            aria-expanded={rulesOpen}
            aria-controls={rulesId}
            onClick={() => setRulesOpen((open) => !open)}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius)] border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] text-[var(--on-surface)] transition-colors duration-100 ease-out hover:bg-[var(--surface-container-low)]"
          >
            <Icon name="help" className="text-[18px]" />
          </button>
        </div>
        <h1 className="player-entry__title">{t("player.entry.title")}</h1>
        <p className="player-entry__intro">{t("player.entry.intro")}</p>
      </header>

      <div id={rulesId} hidden={!rulesOpen}>
        {rulesOpen ? <PlayerRulesSheet game={game} onClose={() => setRulesOpen(false)} /> : null}
      </div>

      <ol
        aria-label={t("player.entry.steps.label")}
        className="m-0 grid list-none grid-cols-2 gap-0 rounded-[var(--radius)] border border-[var(--outline-variant)] bg-[var(--surface-container)] p-1"
      >
        {steps.map((item) => {
          const current = item.id === step;
          return (
            <li
              key={item.id}
              aria-current={current ? "step" : undefined}
              className={`rounded-[var(--radius-sm)] px-3 py-2 text-center text-[14px] leading-[18px] font-semibold tracking-[0.1px] ${
                current
                  ? "bg-[var(--surface-container-lowest)] text-[var(--primary)]"
                  : "text-[var(--on-surface-variant)]"
              }`}
            >
              {item.label}
            </li>
          );
        })}
      </ol>

      {children}

      <footer
        className={`flex flex-col gap-2 border-t border-[var(--outline-variant)] pt-3 ${entryLabelSm} text-[var(--on-surface-variant)]`}
      >
        <span>{t("player.entry.footer.rejoin")}</span>
        {footerAction}
      </footer>
    </div>
  );
}

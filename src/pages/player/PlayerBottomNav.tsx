import { useTranslation } from "react-i18next";
import { Icon } from "../../components/Icon";
import { entryLabelSm } from "./entryStyles";

export type PlayerDestination = "missions" | "accuse" | "reveal";

type Props = {
  active: PlayerDestination;
  onSelect: (destination: PlayerDestination) => void;
};

const DESTINATIONS: ReadonlyArray<{ id: PlayerDestination; icon: string; labelKey: string }> = [
  { id: "missions", icon: "assignment", labelKey: "player.play.nav.missions" },
  { id: "accuse", icon: "policy", labelKey: "player.play.nav.accuse" },
  { id: "reveal", icon: "leaderboard", labelKey: "player.play.nav.reveal" },
];

export function PlayerBottomNav({ active, onSelect }: Props) {
  const { t } = useTranslation();

  return (
    <nav
      aria-label={t("player.play.nav.label")}
      className="player-bottom-nav fixed right-0 bottom-0 left-0 z-20 mx-auto grid max-w-md grid-cols-3 gap-1 border-t border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] px-3 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))]"
    >
      {DESTINATIONS.map((item) => {
        const isCurrent = active === item.id;
        return (
          <button
            key={item.id}
            type="button"
            aria-current={isCurrent ? "page" : undefined}
            onClick={() => onSelect(item.id)}
            className={`flex flex-col items-center justify-center gap-0.5 rounded-[var(--radius)] border-0 px-2 py-1.5 transition-colors duration-100 ease-out ${
              isCurrent
                ? "bg-[var(--primary-container)] text-[var(--on-primary-container)]"
                : "bg-transparent text-[var(--on-surface-variant)] hover:bg-[var(--surface-container-low)]"
            }`}
          >
            <Icon name={item.icon} className="text-[20px]" />
            <span className={`${entryLabelSm} truncate`}>{t(item.labelKey)}</span>
          </button>
        );
      })}
    </nav>
  );
}

import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "../../components/Icon";
import type { Game, GameMission, Player } from "../../domain/game/types";
import { missionDescription } from "../../domain/missionBank/missionDescription";
import type { AppLocale } from "../../i18n/resolveLocale";
import { isAppLocale } from "../../i18n/resolveLocale";
import { DIFFICULTY_ORDER } from "./PlayerMissionCard";
import { entryCard, entryLabelSm, entryPrimaryButton } from "./entryStyles";

type Props = {
  game: Game;
  self: Player;
  missions: GameMission[];
  busy?: boolean;
  onConfirm: () => Promise<void>;
  onRevoke: () => Promise<void>;
};

export function PlayerMissionCheckView({ game, self, missions, busy, onConfirm, onRevoke }: Props) {
  const { t, i18n } = useTranslation();
  const locale: AppLocale = isAppLocale(i18n.language) ? i18n.language : "en";
  const [actionError, setActionError] = useState<string | null>(null);

  const ordered = useMemo(
    () => [...missions].sort((a, b) => DIFFICULTY_ORDER.indexOf(a.difficulty) - DIFFICULTY_ORDER.indexOf(b.difficulty)),
    [missions]
  );

  return (
    <section className="flex flex-col gap-5 pb-28">
      <header className="flex flex-col gap-1">
        <span className={`${entryLabelSm} text-[var(--on-surface-variant)]`}>
          {t("player.missionCheck.phaseEyebrow")}
        </span>
        <h1 className="player-entry__title">{t("player.missionCheck.heading")}</h1>
        <p className="player-entry__intro">{t("player.missionCheck.intro", { name: self.nickname })}</p>
        <p className="text-xs text-[var(--on-surface-variant)]">
          {t("player.missionCheck.gameCode", { code: game.gameCode })}
        </p>
      </header>

      <div className="flex items-start gap-2 rounded-[var(--radius-md)] border border-[var(--outline-variant)] bg-[var(--surface-container-low)] px-4 py-3 text-sm text-[var(--on-surface)]">
        <Icon
          name={self.missionsConfirmed ? "task_alt" : "hourglass_top"}
          className="mt-0.5 shrink-0 text-[18px] text-[var(--primary)]"
        />
        <span>
          {self.missionsConfirmed ? t("player.missionCheck.confirmedWaiting") : t("player.missionCheck.waiting")}
        </span>
      </div>

      <section className="flex flex-col gap-2">
        <h2 className="player-entry__section-title">{t("player.missionCheck.missionsTitle")}</h2>
        {ordered.length === 0 ? (
          <p className={`${entryCard} text-sm text-[var(--on-surface-variant)]`}>
            {t("player.missionCheck.missionsLoading")}
          </p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {ordered.map((mission) => (
              <li key={mission.id} className={`${entryCard} gap-2`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--primary)]">
                    {t(`player.play.difficulty.${mission.difficulty}`)}
                  </span>
                  <span className="font-[family-name:var(--font-mono)] text-xs tabular-nums text-[var(--on-surface-variant)]">
                    {t("player.play.pointsValue", { points: mission.points })}
                  </span>
                </div>
                <p className="text-sm leading-relaxed text-[var(--on-surface)]">
                  {missionDescription(mission, locale)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      {actionError ? (
        <div
          className="flex items-start gap-2 rounded-[var(--radius-md)] border border-[var(--error)]/30 bg-[var(--error-container)] px-4 py-3 text-[14px] leading-[20px] text-[var(--on-error-container)]"
          role="alert"
        >
          <Icon name="error" className="mt-0.5 shrink-0 text-[18px]" />
          <span>{actionError}</span>
        </div>
      ) : null}

      <div className="fixed inset-x-0 bottom-0 z-20 mx-auto flex w-full max-w-md flex-col gap-2 border-t border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] px-[var(--page-margin)] py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {self.missionsConfirmed ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setActionError(null);
              void onRevoke().catch((error: unknown) => {
                setActionError(error instanceof Error ? error.message : String(error));
              });
            }}
            className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded border border-[var(--outline-variant)] bg-[var(--surface-container-low)] px-4 py-2 text-sm font-semibold text-[var(--on-surface)] disabled:opacity-60"
          >
            {busy ? (
              <Icon name="progress_activity" className="icon-spin text-[16px]" />
            ) : (
              <Icon name="undo" className="text-[16px]" />
            )}
            <span>{busy ? t("player.missionCheck.revoking") : t("player.missionCheck.revoke")}</span>
          </button>
        ) : (
          <button
            type="button"
            disabled={busy || ordered.length === 0}
            onClick={() => {
              setActionError(null);
              void onConfirm().catch((error: unknown) => {
                setActionError(error instanceof Error ? error.message : String(error));
              });
            }}
            className={entryPrimaryButton}
          >
            {busy ? (
              <Icon name="progress_activity" className="icon-spin text-[16px]" />
            ) : (
              <Icon name="task_alt" className="text-[16px]" />
            )}
            <span>{busy ? t("player.missionCheck.confirming") : t("player.missionCheck.confirm")}</span>
          </button>
        )}
      </div>
    </section>
  );
}

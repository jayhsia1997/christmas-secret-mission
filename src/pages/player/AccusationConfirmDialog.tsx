import { useEffect, useId, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "../../components/Icon";
import { PresetAvatar } from "../../components/PresetAvatar";
import type { Game, Player } from "../../domain/game/types";
import { missionDescription } from "../../domain/missionBank/missionDescription";
import type { CatalogMission } from "../../firebase/missions/mapMission";
import type { AppLocale } from "../../i18n/resolveLocale";
import { entryLabelSm } from "./entryStyles";

type Props = {
  game: Game;
  target: Player;
  mission: CatalogMission;
  remaining: number;
  locale: AppLocale;
  busy: boolean;
  accusing: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

export function AccusationConfirmDialog({
  game,
  target,
  mission,
  remaining,
  locale,
  busy,
  accusing,
  onCancel,
  onConfirm,
}: Props) {
  const { t } = useTranslation();
  const titleId = useId();
  const descId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    cancelRef.current?.focus();
  }, []);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        if (!accusing) {
          event.preventDefault();
          onCancel();
        }
        return;
      }

      if (event.key !== "Tab" || !dialogRef.current) {
        return;
      }

      const focusable = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      );
      if (focusable.length === 0) {
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;

      if (event.shiftKey) {
        if (active === first || !dialogRef.current.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last || !dialogRef.current.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [accusing, onCancel]);

  const confirmDisabled = busy || accusing || game.paused || remaining <= 0;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/45 px-4 py-6"
      onClick={(event) => {
        if (event.target === event.currentTarget && !accusing) {
          onCancel();
        }
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        className="flex w-full max-w-md flex-col gap-4 rounded-[var(--radius-lg)] border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] p-5 shadow-sm"
      >
        <div className="flex flex-col gap-1">
          <h2 id={titleId} className="text-[20px] leading-[26px] font-bold tracking-[-0.1px] text-[var(--on-surface)]">
            {t("player.play.accuseConfirm.title")}
          </h2>
          <p id={descId} className="text-[13px] leading-[19px] text-[var(--on-surface-variant)]">
            {t("player.play.accuseConfirm.autoNotice")}
          </p>
        </div>

        <div className="flex flex-col gap-3 rounded-[var(--radius)] border border-[var(--outline-variant)] bg-[var(--surface-container-low)] p-3.5">
          <div className="flex flex-col gap-1">
            <span className={`${entryLabelSm} text-[var(--on-surface-variant)]`}>
              {t("player.play.accuseConfirm.targetLabel")}
            </span>
            <div className="flex items-center gap-2">
              <PresetAvatar avatarId={target.avatarId} size="sm" />
              <span className="truncate text-[15px] leading-[20px] font-semibold text-[var(--on-surface)]">
                {target.nickname}
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-1 border-t border-[var(--outline-variant)] pt-2.5">
            <span className={`${entryLabelSm} text-[var(--on-surface-variant)]`}>
              {t("player.play.accuseConfirm.missionLabel")}
            </span>
            <p className="m-0 text-[14px] leading-[21px] break-words text-[var(--on-surface)]">
              {missionDescription(mission, locale)}
            </p>
          </div>

          <dl className="m-0 grid grid-cols-3 gap-2 border-t border-[var(--outline-variant)] pt-2.5">
            <div className="flex flex-col gap-0.5">
              <dt className={`${entryLabelSm} text-[var(--on-surface-variant)]`}>
                {t("player.play.accuseConfirm.successLabel")}
              </dt>
              <dd className="m-0 font-[family-name:var(--font-mono)] text-[14px] font-semibold text-[var(--primary)] tabular-nums">
                {t("player.play.accuseDeltaSuccess", { points: game.accusationSuccessPoints })}
              </dd>
            </div>
            <div className="flex flex-col gap-0.5">
              <dt className={`${entryLabelSm} text-[var(--on-surface-variant)]`}>
                {t("player.play.accuseConfirm.failureLabel")}
              </dt>
              <dd className="m-0 font-[family-name:var(--font-mono)] text-[14px] font-semibold text-[var(--error)] tabular-nums">
                {t("player.play.accuseDeltaFailure", { points: game.accusationFailurePoints })}
              </dd>
            </div>
            <div className="flex flex-col gap-0.5">
              <dt className={`${entryLabelSm} text-[var(--on-surface-variant)]`}>
                {t("player.play.accuseConfirm.remainingLabel")}
              </dt>
              <dd className="m-0 font-[family-name:var(--font-mono)] text-[14px] font-semibold text-[var(--tertiary)] tabular-nums">
                {t("player.play.accuseRemainingCount", {
                  remaining: Math.max(remaining, 0),
                  max: game.accusationLimit,
                })}
              </dd>
            </div>
          </dl>
        </div>

        {game.paused ? (
          <div
            role="status"
            className="flex items-start gap-2 rounded-[var(--radius)] border border-[var(--warning)]/50 bg-[var(--secondary-container)] px-3 py-2 text-[13px] leading-[19px] text-[var(--on-secondary-container)]"
          >
            <Icon name="pause_circle" className="mt-0.5 shrink-0 text-[18px]" />
            <p className="m-0">{t("player.play.paused")}</p>
          </div>
        ) : null}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            ref={cancelRef}
            type="button"
            disabled={accusing}
            onClick={onCancel}
            className="inline-flex items-center justify-center rounded-[var(--radius)] border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] px-4 py-2.5 text-[14px] leading-[18px] font-semibold text-[var(--on-surface)] transition-colors duration-100 hover:bg-[var(--surface-container-low)] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {t("player.play.accuseConfirm.cancel")}
          </button>
          <button
            type="button"
            disabled={confirmDisabled}
            onClick={onConfirm}
            className="inline-flex items-center justify-center gap-1.5 rounded-[var(--radius)] border-0 bg-[var(--tertiary)] px-4 py-2.5 text-[14px] leading-[18px] font-semibold text-[var(--on-tertiary)] transition-opacity duration-100 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Icon
              name={accusing ? "progress_activity" : "gavel"}
              className={accusing ? "icon-spin text-[18px]" : "text-[18px]"}
            />
            {accusing ? t("player.play.accusing") : t("player.play.accuseConfirm.confirm")}
          </button>
        </div>
      </div>
    </div>
  );
}

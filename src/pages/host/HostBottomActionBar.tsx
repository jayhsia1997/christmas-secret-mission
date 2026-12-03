import { useTranslation } from "react-i18next";
import { Icon } from "../../components/Icon";

type Props = {
  paused: boolean;
  busy: boolean;
  busyAction: string | null;
  confirmEnd: boolean;
  pendingCount: number;
  onPause: () => Promise<void>;
  onResume: () => Promise<void>;
  onEndClick: () => void;
  onCancelEnd: () => void;
};

export function HostBottomActionBar({
  paused,
  busy,
  busyAction,
  confirmEnd,
  pendingCount,
  onPause,
  onResume,
  onEndClick,
  onCancelEnd,
}: Props) {
  const { t } = useTranslation();

  return (
    <div
      role="region"
      aria-label={t("host.play.controlsAria")}
      className="host-bottom-bar fixed inset-x-0 bottom-0 z-20 border-t border-[var(--outline-variant)] bg-[var(--surface-container-lowest)]/95 shadow-[0_-4px_16px_rgba(25,28,28,0.06)] backdrop-blur-sm"
    >
      <div className="mx-auto flex w-full max-w-[76rem] flex-col gap-2.5 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {confirmEnd ? (
          <div
            role="alert"
            className="flex flex-col gap-2.5 rounded-md border border-[var(--warning)]/50 bg-[var(--secondary-container)] p-3 text-[var(--on-secondary-container)] sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start gap-2">
              <Icon name="warning" className="mt-0.5 shrink-0 text-[18px]" />
              <p className="player-entry__text text-sm font-medium text-[var(--on-secondary-container)]">
                {t("host.play.endPendingWarning", { count: pendingCount })}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={onEndClick}
                className="flex-1 rounded border-0 bg-[var(--tertiary)] px-3 py-2 text-xs font-semibold text-[var(--on-tertiary)] disabled:opacity-60 sm:flex-none"
              >
                {busyAction === "end" ? t("host.play.ending") : t("host.play.endWithDismiss")}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={onCancelEnd}
                className="flex-1 rounded border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] px-3 py-2 text-xs font-semibold text-[var(--on-surface)] disabled:opacity-60 sm:flex-none"
              >
                {t("host.play.endCancel")}
              </button>
            </div>
          </div>
        ) : null}

        <div className="flex items-center justify-between gap-2.5">
          {paused ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void onResume()}
              className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded border-0 bg-[var(--primary)] px-4 py-2 text-sm font-semibold text-[var(--on-primary)] transition-opacity duration-100 disabled:opacity-60"
            >
              <Icon name="play_arrow" className="text-[18px]" />
              <span>{busyAction === "resume" ? t("host.play.resuming") : t("host.play.resume")}</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => void onPause()}
              className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded border border-[var(--outline-variant)] bg-[var(--surface-container-low)] px-4 py-2 text-sm font-semibold text-[var(--on-surface)] transition-opacity duration-100 disabled:opacity-60"
            >
              <Icon name="pause" className="text-[18px]" />
              <span>{busyAction === "pause" ? t("host.play.pausing") : t("host.play.pause")}</span>
            </button>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={onEndClick}
            className="inline-flex min-h-9 shrink-0 items-center justify-center gap-1.5 rounded border-0 bg-[var(--tertiary)] px-3.5 py-1.5 text-xs font-semibold text-[var(--on-tertiary)] transition-opacity duration-100 disabled:opacity-60"
          >
            <Icon name="celebration" className="text-[16px]" />
            <span>{busyAction === "end" ? t("host.play.ending") : t("host.play.end")}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

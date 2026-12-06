import { useEffect, useId, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "../../components/Icon";

type Props = {
  gameCode: string;
  busy: boolean;
  cancelling: boolean;
  error: string | null;
  onDismiss: () => void;
  onConfirm: () => void;
};

export function CancelGameDialog({ gameCode, busy, cancelling, error, onDismiss, onConfirm }: Props) {
  const { t } = useTranslation();
  const titleId = useId();
  const descId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const dismissRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    dismissRef.current?.focus();
  }, []);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        if (!cancelling) {
          event.preventDefault();
          onDismiss();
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
  }, [cancelling, onDismiss]);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/45 px-4 py-6"
      onClick={(event) => {
        if (event.target === event.currentTarget && !cancelling) {
          onDismiss();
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
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <h2
              id={titleId}
              className="text-[20px] leading-[26px] font-bold tracking-[-0.1px] text-[var(--on-surface)]"
            >
              {t("host.cancelConfirm.title")}
            </h2>
            <span className="rounded bg-[var(--surface-container-low)] px-2 py-0.5 font-[family-name:var(--font-mono)] text-xs font-semibold text-[var(--on-surface-variant)] tabular-nums">
              {gameCode}
            </span>
          </div>
          <p id={descId} className="m-0 text-[14px] leading-[21px] text-[var(--on-surface-variant)]">
            {t("host.cancelConfirm.description")}
          </p>
        </div>

        {error ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-[var(--radius)] border border-[var(--error)]/30 bg-[var(--error-container)] px-3 py-2.5 text-[13px] leading-[19px] text-[var(--on-error-container)]"
          >
            <Icon name="error" className="mt-0.5 shrink-0 text-[18px]" />
            <span>{error}</span>
          </div>
        ) : null}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            ref={dismissRef}
            type="button"
            disabled={cancelling}
            onClick={onDismiss}
            className="inline-flex items-center justify-center rounded-[var(--radius)] border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] px-4 py-2.5 text-[14px] leading-[18px] font-semibold text-[var(--on-surface)] transition-colors duration-100 hover:bg-[var(--surface-container-low)] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {t("host.cancelConfirm.keep")}
          </button>
          <button
            type="button"
            disabled={busy || cancelling}
            onClick={onConfirm}
            className="inline-flex items-center justify-center gap-1.5 rounded-[var(--radius)] border-0 bg-[var(--error)] px-4 py-2.5 text-[14px] leading-[18px] font-semibold text-[var(--on-error)] transition-opacity duration-100 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Icon
              name={cancelling ? "progress_activity" : "cancel"}
              className={cancelling ? "icon-spin text-[18px]" : "text-[18px]"}
            />
            <span>{cancelling ? t("host.cancelConfirm.cancelling") : t("host.cancelConfirm.confirm")}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

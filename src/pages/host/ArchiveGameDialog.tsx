import { useEffect, useId, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "../../components/Icon";

type Props = {
  gameCode: string;
  busy: boolean;
  archiving: boolean;
  error: string | null;
  onCancel: () => void;
  onConfirm: () => void;
};

export function ArchiveGameDialog({ gameCode, busy, archiving, error, onCancel, onConfirm }: Props) {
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
        if (!archiving) {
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
  }, [archiving, onCancel]);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/45 px-4 py-6"
      onClick={(event) => {
        if (event.target === event.currentTarget && !archiving) {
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
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <h2
              id={titleId}
              className="text-[20px] leading-[26px] font-bold tracking-[-0.1px] text-[var(--on-surface)]"
            >
              {t("host.results.archiveConfirm.title")}
            </h2>
            <span className="rounded bg-[var(--surface-container-low)] px-2 py-0.5 font-[family-name:var(--font-mono)] text-xs font-semibold text-[var(--on-surface-variant)] tabular-nums">
              {gameCode}
            </span>
          </div>
          <p id={descId} className="m-0 text-[14px] leading-[21px] text-[var(--on-surface-variant)]">
            {t("host.results.archiveConfirm.description")}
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
            ref={cancelRef}
            type="button"
            disabled={archiving}
            onClick={onCancel}
            className="inline-flex items-center justify-center rounded-[var(--radius)] border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] px-4 py-2.5 text-[14px] leading-[18px] font-semibold text-[var(--on-surface)] transition-colors duration-100 hover:bg-[var(--surface-container-low)] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {t("host.results.archiveConfirm.cancel")}
          </button>
          <button
            type="button"
            disabled={busy || archiving}
            onClick={onConfirm}
            className="inline-flex items-center justify-center gap-1.5 rounded-[var(--radius)] border-0 bg-[var(--primary)] px-4 py-2.5 text-[14px] leading-[18px] font-semibold text-[var(--on-primary)] transition-opacity duration-100 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Icon
              name={archiving ? "progress_activity" : "inventory_2"}
              className={archiving ? "icon-spin text-[18px]" : "text-[18px]"}
            />
            <span>{archiving ? t("host.results.archiving") : t("host.results.archiveConfirm.confirm")}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

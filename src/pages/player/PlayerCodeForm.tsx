import { useId } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "../../components/Icon";
import { entryCard, entryHint, entryInput, entryLabel, entryPrimaryButton } from "./entryStyles";
import { EntryAlert } from "./EntryAlert";

type Props = {
  code: string;
  onCodeChange: (value: string) => void;
  onSubmit: (code: string) => void;
  checking?: boolean;
  error?: string | null;
};

export function PlayerCodeForm({ code, onCodeChange, onSubmit, checking, error }: Props) {
  const { t } = useTranslation();
  const hintId = useId();

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(code);
      }}
    >
      <div className={entryCard}>
        <label className="flex flex-col gap-1">
          <span className={entryLabel}>{t("player.entry.code.label")}</span>
          <span className="relative flex items-center">
            <Icon name="qr_code_2" className="pointer-events-none absolute left-3 text-[18px] text-[var(--outline)]" />
            <input
              value={code}
              onChange={(event) => onCodeChange(event.target.value.toUpperCase())}
              disabled={checking}
              autoCapitalize="characters"
              autoCorrect="off"
              autoComplete="off"
              spellCheck={false}
              maxLength={6}
              aria-describedby={hintId}
              placeholder={t("player.entry.code.placeholder")}
              className={`${entryInput} bg-[var(--surface-container-low)] pl-10 font-[family-name:var(--font-mono)] tracking-[0.15em] uppercase tabular-nums`}
            />
          </span>
          <span id={hintId} className={entryHint}>
            {t("player.entry.code.hint")}
          </span>
        </label>

        {checking ? (
          <div role="status" className="flex items-center gap-2 text-[14px] text-[var(--on-surface-variant)]">
            <Icon name="progress_activity" className="icon-spin text-[18px] text-[var(--primary)]" />
            {t("player.entry.code.checking")}
          </div>
        ) : null}
        {error ? <EntryAlert>{error}</EntryAlert> : null}
      </div>

      <button type="submit" disabled={checking || code.trim().length === 0} className={entryPrimaryButton}>
        {t("player.entry.code.submit")}
        <Icon name="arrow_forward" className="text-[18px]" />
      </button>
    </form>
  );
}

import { useTranslation } from "react-i18next";

type Props = {
  code: string;
  onCodeChange: (value: string) => void;
  onSubmit: (code: string) => void;
  busy?: boolean;
};

export function PlayerCodeForm({ code, onCodeChange, onSubmit, busy }: Props) {
  const { t } = useTranslation();

  return (
    <form
      className="flex flex-col gap-4 rounded-md border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] p-4"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(code);
      }}
    >
      <p className="text-sm text-[var(--on-surface-variant)]">{t("player.join.intro")}</p>
      <label className="flex flex-col gap-2 text-sm font-semibold text-[var(--on-surface)]">
        <span>{t("player.join.codeLabel")}</span>
        <input
          value={code}
          onChange={(event) => onCodeChange(event.target.value.toUpperCase())}
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          maxLength={6}
          className="rounded border border-[var(--outline-variant)] bg-[var(--surface-container-low)] px-4 py-3 font-[family-name:var(--font-mono)] text-[22px] tracking-[0.2em] text-[var(--primary)] uppercase tabular-nums outline-none focus:border-[var(--primary)] focus:ring-1 focus:ring-[var(--primary)]"
          placeholder={t("player.join.codePlaceholder")}
        />
      </label>
      <button
        type="submit"
        disabled={busy || code.trim().length === 0}
        className="rounded bg-[var(--primary)] px-4 py-3 text-base font-semibold text-[var(--on-primary)] disabled:opacity-60"
      >
        {t("player.join.continue")}
      </button>
    </form>
  );
}

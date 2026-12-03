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
      className="flex max-w-md flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(code);
      }}
    >
      <p className="text-sm text-[var(--muted)]">{t("player.join.intro")}</p>
      <label className="flex flex-col gap-2 text-sm text-[var(--ink)]">
        <span>{t("player.join.codeLabel")}</span>
        <input
          value={code}
          onChange={(event) => onCodeChange(event.target.value.toUpperCase())}
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          maxLength={6}
          className="rounded-lg border border-[var(--line)] bg-[var(--bg-elevated)] px-4 py-3 font-[family-name:var(--font-display)] text-2xl tracking-[0.2em] text-[var(--ink)] uppercase"
          placeholder={t("player.join.codePlaceholder")}
        />
      </label>
      <button
        type="submit"
        disabled={busy || code.trim().length === 0}
        className="rounded-lg bg-[var(--accent)] px-4 py-3 text-base font-semibold text-[var(--accent-ink)] disabled:opacity-60"
      >
        {t("player.join.continue")}
      </button>
    </form>
  );
}

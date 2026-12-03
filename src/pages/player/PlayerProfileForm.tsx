import { useState } from "react";
import { useTranslation } from "react-i18next";
import { AvatarBadge } from "../../components/AvatarBadge";
import { PRESET_AVATAR_IDS } from "../../domain/game/avatars";

type Props = {
  busy?: boolean;
  onSubmit: (input: { nickname: string; avatarId: string }) => Promise<void>;
};

export function PlayerProfileForm({ busy, onSubmit }: Props) {
  const { t } = useTranslation();
  const [nickname, setNickname] = useState("");
  const [avatarId, setAvatarId] = useState<string>(PRESET_AVATAR_IDS[0]);
  const [error, setError] = useState<string | null>(null);

  return (
    <form
      className="flex flex-col gap-5 rounded-md border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] p-4"
      onSubmit={(event) => {
        event.preventDefault();
        setError(null);
        void onSubmit({ nickname, avatarId }).catch((err: unknown) => {
          setError(err instanceof Error ? err.message : String(err));
        });
      }}
    >
      <p className="text-sm text-[var(--on-surface-variant)]">{t("player.profile.intro")}</p>

      <label className="flex flex-col gap-2 text-sm font-semibold text-[var(--on-surface)]">
        <span>{t("player.profile.nickname")}</span>
        <input
          value={nickname}
          onChange={(event) => setNickname(event.target.value)}
          maxLength={24}
          className="rounded border border-[var(--outline-variant)] bg-[var(--surface-container-low)] px-4 py-3 text-base text-[var(--on-surface)] outline-none focus:border-[var(--primary)] focus:ring-1 focus:ring-[var(--primary)]"
          autoComplete="nickname"
        />
      </label>

      <fieldset className="flex flex-col gap-3">
        <legend className="text-sm font-semibold text-[var(--on-surface)]">{t("player.profile.avatar")}</legend>
        <div className="grid grid-cols-4 gap-2">
          {PRESET_AVATAR_IDS.map((id) => {
            const selected = id === avatarId;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setAvatarId(id)}
                aria-pressed={selected}
                className={`rounded border px-2 py-3 text-center text-sm transition-colors duration-100 ${
                  selected
                    ? "border-[var(--primary)] bg-[var(--primary-container)] text-[var(--on-primary-container)]"
                    : "border-[var(--outline-variant)] bg-[var(--surface)] text-[var(--on-surface-variant)]"
                }`}
              >
                <span className="mx-auto block w-fit">
                  <AvatarBadge avatarId={id} size="sm" />
                </span>
                <span className="mt-1 block text-xs">{t(`player.avatars.${id}.label`)}</span>
              </button>
            );
          })}
        </div>
      </fieldset>

      {error ? (
        <p
          className="rounded border border-[var(--error)]/40 bg-[var(--error-container)] px-3 py-2 text-sm text-[var(--on-error-container)]"
          role="alert"
        >
          {error}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={busy || nickname.trim().length === 0}
        className="rounded bg-[var(--primary)] px-4 py-3 text-base font-semibold text-[var(--on-primary)] disabled:opacity-60"
      >
        {busy ? t("player.profile.joining") : t("player.profile.join")}
      </button>
    </form>
  );
}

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
      className="flex max-w-md flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        setError(null);
        void onSubmit({ nickname, avatarId }).catch((err: unknown) => {
          setError(err instanceof Error ? err.message : String(err));
        });
      }}
    >
      <p className="text-sm text-[var(--muted)]">{t("player.profile.intro")}</p>

      <label className="flex flex-col gap-2 text-sm text-[var(--ink)]">
        <span>{t("player.profile.nickname")}</span>
        <input
          value={nickname}
          onChange={(event) => setNickname(event.target.value)}
          maxLength={24}
          className="rounded-lg border border-[var(--line)] bg-[var(--bg-elevated)] px-4 py-3 text-base text-[var(--ink)]"
          autoComplete="nickname"
        />
      </label>

      <fieldset className="flex flex-col gap-3">
        <legend className="text-sm font-semibold text-[var(--ink)]">{t("player.profile.avatar")}</legend>
        <div className="grid grid-cols-4 gap-2">
          {PRESET_AVATAR_IDS.map((id) => {
            const selected = id === avatarId;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setAvatarId(id)}
                aria-pressed={selected}
                className={`rounded-xl border px-2 py-3 text-center text-sm ${
                  selected
                    ? "border-[var(--focus)] bg-[var(--bg-elevated)] text-[var(--ink)]"
                    : "border-[var(--line)] text-[var(--muted)]"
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
        <p className="text-sm text-red-300" role="alert">
          {error}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={busy || nickname.trim().length === 0}
        className="rounded-lg bg-[var(--accent)] px-4 py-3 text-base font-semibold text-[var(--accent-ink)] disabled:opacity-60"
      >
        {busy ? t("player.profile.joining") : t("player.profile.join")}
      </button>
    </form>
  );
}

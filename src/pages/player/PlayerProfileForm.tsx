import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "../../components/Icon";
import { PRESET_AVATAR_ICONS } from "../../components/presetAvatarIcons";
import { PRESET_AVATAR_IDS } from "../../domain/game/avatars";
import { entryCard, entryHint, entryInput, entryLabel, entryLabelSm, entryPrimaryButton } from "./entryStyles";
import { EntryAlert } from "./EntryAlert";

type Props = {
  gameCode: string;
  busy?: boolean;
  onSubmit: (input: { nickname: string; avatarId: string }) => Promise<void>;
};

export function PlayerProfileForm({ gameCode, busy, onSubmit }: Props) {
  const { t } = useTranslation();
  const [nickname, setNickname] = useState("");
  const [avatarId, setAvatarId] = useState<string>(PRESET_AVATAR_IDS[0]);
  const [error, setError] = useState<string | null>(null);
  const hintId = useId();
  const avatarGroupName = useId();

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        setError(null);
        void onSubmit({ nickname, avatarId }).catch((err: unknown) => {
          setError(err instanceof Error ? err.message : String(err));
        });
      }}
    >
      <div className={entryCard}>
        <div className="flex items-center justify-between gap-3 border-b border-[var(--outline-variant)] pb-3">
          <div className="flex flex-col gap-1">
            <span className={entryHint}>{t("player.entry.profile.codeCaption")}</span>
            <span className="font-[family-name:var(--font-mono)] text-[22px] leading-7 font-semibold tracking-[1px] text-[var(--primary)] tabular-nums">
              {gameCode}
            </span>
          </div>
          <span className="inline-flex items-center gap-1 rounded-[var(--radius)] bg-[var(--secondary-container)] px-3 py-2 text-[var(--on-secondary-container)]">
            <Icon name="verified" className="text-[18px]" />
            <span className={entryLabelSm}>{t("player.entry.profile.verified")}</span>
          </span>
        </div>

        <label className="flex flex-col gap-1">
          <span className={entryLabel}>{t("player.entry.profile.nickname")}</span>
          <input
            value={nickname}
            onChange={(event) => setNickname(event.target.value)}
            maxLength={24}
            autoComplete="nickname"
            aria-describedby={hintId}
            placeholder={t("player.entry.profile.nicknamePlaceholder")}
            className={`${entryInput} bg-[var(--surface-container-lowest)]`}
          />
          <span id={hintId} className={entryHint}>
            {t("player.entry.profile.nicknameHint")}
          </span>
        </label>

        <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
          <legend className={`${entryLabel} mb-2 p-0`}>{t("player.entry.profile.avatar")}</legend>
          <div className="grid grid-cols-4 gap-2">
            {PRESET_AVATAR_IDS.map((id) => (
              <label
                key={id}
                className="relative flex cursor-pointer flex-col items-center gap-1 rounded-[var(--radius)] border border-[var(--outline-variant)] bg-[var(--surface-container-low)] px-1 py-3 text-[var(--on-surface-variant)] transition-colors duration-100 ease-out hover:bg-[var(--surface-container)] has-[:checked]:border-[var(--primary)] has-[:checked]:bg-[var(--primary-container)] has-[:checked]:text-[var(--on-primary-container)] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[var(--accent-gold)]"
              >
                <input
                  type="radio"
                  name={avatarGroupName}
                  value={id}
                  checked={avatarId === id}
                  onChange={() => setAvatarId(id)}
                  className="absolute inset-0 m-0 cursor-pointer opacity-0"
                />
                <Icon name={PRESET_AVATAR_ICONS[id]} className="text-[20px]" />
                <span className={`text-center ${entryLabelSm}`}>{t(`player.avatars.${id}.label`)}</span>
              </label>
            ))}
          </div>
        </fieldset>

        {error ? <EntryAlert>{error}</EntryAlert> : null}
      </div>

      <button type="submit" disabled={busy || nickname.trim().length === 0} className={entryPrimaryButton}>
        <Icon name={busy ? "progress_activity" : "login"} className={busy ? "icon-spin text-[18px]" : "text-[18px]"} />
        {busy ? t("player.entry.profile.joining") : t("player.entry.profile.submit")}
      </button>
    </form>
  );
}

import type { PresetAvatarId } from "../domain/game/avatars";
import { Icon } from "./Icon";
import { PRESET_AVATAR_ICONS } from "./presetAvatarIcons";

const TONES: Record<PresetAvatarId, string> = {
  holly: "bg-[var(--primary-container)] text-[var(--on-primary-container)]",
  bell: "bg-[var(--secondary-container)] text-[var(--on-secondary-container)]",
  gift: "bg-[var(--tertiary-container)] text-[var(--on-tertiary-container)]",
  tree: "bg-[var(--surface-container-high)] text-[var(--on-surface)]",
  star: "bg-[var(--secondary-container)] text-[var(--on-secondary-container)]",
  candle: "bg-[var(--tertiary-container)] text-[var(--on-tertiary-container)]",
  mitten: "bg-[var(--primary-container)] text-[var(--on-primary-container)]",
  sled: "bg-[var(--surface-container-high)] text-[var(--on-surface)]",
};

function isKnown(avatarId: string): avatarId is PresetAvatarId {
  return avatarId in PRESET_AVATAR_ICONS;
}

type Props = {
  avatarId: string;
  /** Evergreen fill used for the viewer's own seat. */
  emphasized?: boolean;
};

/** Round tonal avatar showing the preset's icon. Decorative: pair it with the Player's name. */
export function PresetAvatar({ avatarId, emphasized }: Props) {
  const known = isKnown(avatarId);
  const tone = emphasized
    ? "bg-[var(--primary)] text-[var(--on-primary)]"
    : known
      ? TONES[avatarId]
      : "bg-[var(--surface-container-high)] text-[var(--on-surface)]";

  return (
    <span className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${tone}`}>
      <Icon name={known ? PRESET_AVATAR_ICONS[avatarId] : "person"} className="text-[20px]" />
    </span>
  );
}

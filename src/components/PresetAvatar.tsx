import { resolvePresetAvatarId } from "../domain/game/avatars";
import { Icon } from "./Icon";
import { PRESET_AVATAR_IMAGES } from "./presetAvatarImages";

type Props = {
  avatarId: string;
  emphasized?: boolean;
  size?: "sm" | "md" | "lg";
};

/** Decorative: the surrounding UI supplies the Player or avatar name. */
export function PresetAvatar({ avatarId, emphasized, size = "md" }: Props) {
  const id = resolvePresetAvatarId(avatarId);
  const dim = size === "lg" ? "h-12 w-12" : size === "sm" ? "h-8 w-8" : "h-9 w-9";

  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--surface-container-high)] ${dim} ${emphasized ? "ring-2 ring-[var(--primary)] ring-offset-2 ring-offset-[var(--surface)]" : ""}`}
    >
      {id ? (
        <img
          src={PRESET_AVATAR_IMAGES[id]}
          alt=""
          draggable={false}
          width={256}
          height={256}
          className="h-full w-full object-cover"
        />
      ) : (
        <Icon name="person" className="text-[20px] text-[var(--on-surface)]" />
      )}
    </span>
  );
}

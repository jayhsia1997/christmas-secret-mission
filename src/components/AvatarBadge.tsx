import { useTranslation } from "react-i18next";
import { resolvePresetAvatarId } from "../domain/game/avatars";
import { PresetAvatar } from "./PresetAvatar";

type Props = {
  avatarId: string;
  size?: "sm" | "md" | "lg";
};

export function AvatarBadge({ avatarId, size = "md" }: Props) {
  const { t } = useTranslation();
  const id = resolvePresetAvatarId(avatarId);
  const label = id ? t(`player.avatars.${id}.label`) : avatarId;

  return (
    <span title={label} aria-label={label} className="inline-flex shrink-0">
      <PresetAvatar avatarId={avatarId} size={size} />
    </span>
  );
}

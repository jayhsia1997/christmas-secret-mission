import { useTranslation } from "react-i18next";

const AVATAR_TONES: Record<string, string> = {
  holly: "#3f6b4e",
  bell: "#6b5a2e",
  gift: "#6b3a3a",
  tree: "#2e5a45",
  star: "#6b5e2e",
  candle: "#5a3f2e",
  mitten: "#3f4f6b",
  sled: "#4a3f5a",
};

type Props = {
  avatarId: string;
  size?: "sm" | "md" | "lg";
};

export function AvatarBadge({ avatarId, size = "md" }: Props) {
  const { t } = useTranslation();
  const label = t(`player.avatars.${avatarId}.label`, {
    defaultValue: avatarId,
  });
  const initial = label.slice(0, 1);
  const tone = AVATAR_TONES[avatarId] ?? "#3f6b4e";
  const dim = size === "lg" ? "h-12 w-12 text-lg" : size === "sm" ? "h-8 w-8 text-xs" : "h-10 w-10 text-sm";

  return (
    <span
      title={label}
      aria-label={label}
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-[var(--ink)] ${dim}`}
      style={{ backgroundColor: tone }}
    >
      {initial}
    </span>
  );
}

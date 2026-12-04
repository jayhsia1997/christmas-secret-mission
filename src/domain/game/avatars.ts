export const PRESET_AVATAR_IDS = [
  "santa",
  "mrs-claus",
  "reindeer",
  "snowman",
  "elf",
  "polar-bear",
  "penguin",
  "fox",
  "cat",
  "dog",
  "rabbit",
  "owl",
  "gingerbread",
  "tree",
  "nutcracker",
  "angel",
  "robin",
  "mouse",
  "hot-chocolate",
  "star",
] as const;

export type PresetAvatarId = (typeof PRESET_AVATAR_IDS)[number];

export function isPresetAvatarId(value: string): value is PresetAvatarId {
  return (PRESET_AVATAR_IDS as readonly string[]).includes(value);
}

// Display compatibility only: new Players choose from PRESET_AVATAR_IDS.
const LEGACY_AVATAR_ALIASES: Record<string, PresetAvatarId> = {
  holly: "reindeer",
  bell: "elf",
  gift: "santa",
  candle: "angel",
  mitten: "snowman",
  sled: "penguin",
};

export function resolvePresetAvatarId(value: string): PresetAvatarId | undefined {
  if (isPresetAvatarId(value)) return value;
  return Object.hasOwn(LEGACY_AVATAR_ALIASES, value) ? LEGACY_AVATAR_ALIASES[value] : undefined;
}

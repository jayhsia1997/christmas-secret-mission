export const PRESET_AVATAR_IDS = [
  'holly',
  'bell',
  'gift',
  'tree',
  'star',
  'candle',
  'mitten',
  'sled',
] as const

export type PresetAvatarId = (typeof PRESET_AVATAR_IDS)[number]

export function isPresetAvatarId(value: string): value is PresetAvatarId {
  return (PRESET_AVATAR_IDS as readonly string[]).includes(value)
}

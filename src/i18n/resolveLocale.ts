export type AppLocale = 'zh-Hant' | 'en'

export const LOCALE_STORAGE_KEY = 'csm.locale'

export function isAppLocale(value: string): value is AppLocale {
  return value === 'zh-Hant' || value === 'en'
}

export function resolveLocale(
  browserLanguages: readonly string[],
  storedLocale: string | null,
): AppLocale {
  if (storedLocale !== null && isAppLocale(storedLocale)) {
    return storedLocale
  }

  for (const language of browserLanguages) {
    if (language.toLowerCase().startsWith('zh')) {
      return 'zh-Hant'
    }
  }

  return 'en'
}

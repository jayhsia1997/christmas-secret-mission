import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import en from "./locales/en.json";
import zhHant from "./locales/zh-Hant.json";
import { LOCALE_STORAGE_KEY, resolveLocale, type AppLocale } from "./resolveLocale";

export function readStoredLocale(): string | null {
  try {
    return window.localStorage.getItem(LOCALE_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function persistLocale(locale: AppLocale): void {
  try {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
  } catch {
    // Ignore quota / private-mode failures; UI locale still changes in-session.
  }
}

const initialLocale = resolveLocale(
  typeof navigator === "undefined" ? [] : navigator.languages,
  typeof window === "undefined" ? null : readStoredLocale()
);

function syncDocumentLang(locale: string): void {
  if (typeof document === "undefined") {
    return;
  }
  document.documentElement.lang = locale;
}

void i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    "zh-Hant": { translation: zhHant },
  },
  lng: initialLocale,
  fallbackLng: "en",
  interpolation: {
    escapeValue: false,
  },
});

syncDocumentLang(initialLocale);
i18n.on("languageChanged", syncDocumentLang);

export async function setAppLocale(locale: AppLocale): Promise<void> {
  persistLocale(locale);
  await i18n.changeLanguage(locale);
}

export { i18n, LOCALE_STORAGE_KEY, resolveLocale };
export type { AppLocale };

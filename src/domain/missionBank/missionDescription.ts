import type { AppLocale } from "../../i18n/resolveLocale";

export function missionDescription(
  mission: { descriptionEn: string; descriptionZh: string },
  locale: AppLocale
): string {
  return locale === "zh-Hant" ? mission.descriptionZh : mission.descriptionEn;
}

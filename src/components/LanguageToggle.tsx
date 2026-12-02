import { useTranslation } from 'react-i18next'
import { setAppLocale, type AppLocale } from '../i18n'

const OPTIONS: readonly AppLocale[] = ['zh-Hant', 'en']

export function LanguageToggle() {
  const { i18n, t } = useTranslation()
  const current = (i18n.resolvedLanguage ?? i18n.language) as string

  return (
    <label className="language-toggle">
      <span className="language-toggle__label">{t('nav.language')}</span>
      <select
        aria-label={t('nav.language')}
        value={OPTIONS.includes(current as AppLocale) ? current : 'en'}
        onChange={(event) => {
          void setAppLocale(event.target.value as AppLocale)
        }}
      >
        <option value="zh-Hant">繁體中文</option>
        <option value="en">English</option>
      </select>
    </label>
  )
}

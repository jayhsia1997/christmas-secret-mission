import { useTranslation } from 'react-i18next'

const SECTIONS = [
  'missions',
  'submissions',
  'accusations',
  'scoring',
  'phases',
] as const

export function RulesPage() {
  const { t } = useTranslation()

  return (
    <section className="page rules-page">
      <h1>{t('rules.title')}</h1>
      <p className="lede">{t('rules.intro')}</p>
      {SECTIONS.map((section) => (
        <article key={section} className="rules-section">
          <h2>{t(`rules.${section}Title`)}</h2>
          <p>{t(`rules.${section}Body`)}</p>
        </article>
      ))}
    </section>
  )
}

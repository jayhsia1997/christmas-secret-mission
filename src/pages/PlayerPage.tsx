import { useTranslation } from 'react-i18next'

export function PlayerPage() {
  const { t } = useTranslation()

  return (
    <section className="page">
      <h1>{t('player.title')}</h1>
      <p>{t('player.placeholder')}</p>
    </section>
  )
}

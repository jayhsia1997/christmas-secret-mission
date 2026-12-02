import { useTranslation } from 'react-i18next'

export function HostPage() {
  const { t } = useTranslation()

  return (
    <section className="page">
      <h1>{t('host.title')}</h1>
      <p>{t('host.placeholder')}</p>
    </section>
  )
}

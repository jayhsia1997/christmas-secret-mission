import { NavLink, Outlet } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { LanguageToggle } from './LanguageToggle'

export function AppLayout() {
  const { t } = useTranslation()

  return (
    <div className="app-shell">
      <header className="app-header">
        <NavLink to="/" className="app-brand">
          {t('app.title')}
        </NavLink>
        <nav className="app-nav" aria-label={t('nav.home')}>
          <NavLink to="/">{t('nav.home')}</NavLink>
          <NavLink to="/rules">{t('nav.rules')}</NavLink>
          <NavLink to="/host">{t('nav.host')}</NavLink>
          <NavLink to="/player">{t('nav.player')}</NavLink>
        </nav>
        <LanguageToggle />
      </header>
      <main className="app-main">
        <Outlet />
      </main>
    </div>
  )
}

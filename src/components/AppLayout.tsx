import { useEffect, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { NavLink, Outlet } from "react-router-dom";
import { LanguageToggle } from "./LanguageToggle";

export function AppLayout() {
  const { t } = useTranslation();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuId = useId();
  const closeMenu = () => setMenuOpen(false);

  useEffect(() => {
    if (!menuOpen) {
      return;
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [menuOpen]);

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="app-header__bar">
          <NavLink to="/" className="app-brand" onClick={closeMenu}>
            {t("app.title")}
          </NavLink>
          <button
            type="button"
            className="menu-toggle"
            aria-expanded={menuOpen}
            aria-controls={menuId}
            aria-label={menuOpen ? t("nav.closeMenu") : t("nav.openMenu")}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <span className="menu-toggle__icon" aria-hidden="true" />
          </button>
          <div className="app-header__desktop-tools">
            <LanguageToggle />
          </div>
        </div>
        <div id={menuId} className={menuOpen ? "app-header__panel is-open" : "app-header__panel"}>
          <nav className="app-nav" aria-label={t("nav.menu")}>
            <NavLink to="/" onClick={closeMenu}>
              {t("nav.home")}
            </NavLink>
            <NavLink to="/rules" onClick={closeMenu}>
              {t("nav.rules")}
            </NavLink>
            <NavLink to="/host" onClick={closeMenu}>
              {t("nav.host")}
            </NavLink>
            <NavLink to="/player" onClick={closeMenu}>
              {t("nav.player")}
            </NavLink>
          </nav>
          <div className="app-header__mobile-tools">
            <LanguageToggle />
          </div>
        </div>
      </header>
      <main className="app-main">
        <Outlet />
      </main>
    </div>
  );
}

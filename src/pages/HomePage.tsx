import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";

export function HomePage() {
  const { t } = useTranslation();

  return (
    <section className="page home-page">
      <header className="home-hero">
        <p className="home-hero__eyebrow">{t("home.eyebrow")}</p>
        <h1 className="home-hero__title">{t("app.title")}</h1>
        <p className="home-hero__lede">{t("app.tagline")}</p>
      </header>

      <ul className="home-links">
        <li>
          <Link to="/host">{t("home.hostCta")}</Link>
          <p>{t("home.hostHint")}</p>
        </li>
        <li>
          <Link to="/player">{t("home.playerCta")}</Link>
          <p>{t("home.playerHint")}</p>
        </li>
        <li>
          <Link to="/rules">{t("home.rulesCta")}</Link>
          <p>{t("home.rulesHint")}</p>
        </li>
      </ul>
    </section>
  );
}

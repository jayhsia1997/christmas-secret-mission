import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";

export function HomePage() {
  const { t } = useTranslation();

  return (
    <section className="page home-page">
      <h1>{t("app.title")}</h1>
      <p className="lede">{t("app.tagline")}</p>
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
        </li>
      </ul>
    </section>
  );
}

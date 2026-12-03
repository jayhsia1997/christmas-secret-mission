import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAppServices } from "./app/services";
import { AppLayout } from "./components/AppLayout";
import { HomePage } from "./pages/HomePage";
import { HostPage } from "./pages/HostPage";
import { PlayerPage } from "./pages/PlayerPage";
import { RulesPage } from "./pages/RulesPage";

function FirebaseStatus() {
  const { t } = useTranslation();
  const { playerJoin } = useAppServices();

  if (playerJoin) {
    return null;
  }

  return (
    <p className="firebase-banner" role="status">
      {t("firebase.unconfigured")}
    </p>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <FirebaseStatus />
      <Routes>
        <Route element={<AppLayout />}>
          <Route index element={<HomePage />} />
          <Route path="rules" element={<RulesPage />} />
          <Route path="host" element={<HostPage />} />
          <Route path="player" element={<PlayerPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./i18n";
import "./index.css";
import App from "./App.tsx";
import { AppServicesContext, type AppServices } from "./app/services";
import { firebaseInit } from "./firebase/client";
import { createFirebasePlayerJoinGateway } from "./firebase/players/playerJoinGateway";
import { createFirebasePlayerPlayGateway } from "./firebase/players/playerPlayGateway";

const services: AppServices = {
  playerJoin: firebaseInit.ok ? createFirebasePlayerJoinGateway(firebaseInit.clients) : null,
  playerPlay: firebaseInit.ok ? createFirebasePlayerPlayGateway(firebaseInit.clients) : null,
};

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AppServicesContext value={services}>
      <App />
    </AppServicesContext>
  </StrictMode>
);

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./i18n";
import "./index.css";
import App from "./App.tsx";
import { APP_RELEASE_IDENTITY } from "./app/releaseIdentity";
import { AppServicesContext, type AppServices } from "./app/services";
import { firebaseInit } from "./firebase/client";
import { createFirebaseHostLiveGateway } from "./firebase/host/hostLiveGateway";
import { createFirebasePlayerJoinGateway } from "./firebase/players/playerJoinGateway";
import { createFirebasePlayerPlayGateway } from "./firebase/players/playerPlayGateway";

window.__APP_RELEASE_IDENTITY__ = APP_RELEASE_IDENTITY;

const services: AppServices = {
  playerJoin: firebaseInit.ok ? createFirebasePlayerJoinGateway(firebaseInit.clients) : null,
  playerPlay: firebaseInit.ok ? createFirebasePlayerPlayGateway(firebaseInit.clients) : null,
  hostLive: firebaseInit.ok ? createFirebaseHostLiveGateway(firebaseInit.clients) : null,
};

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AppServicesContext value={services}>
      <App />
    </AppServicesContext>
  </StrictMode>
);

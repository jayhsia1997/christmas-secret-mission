import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../i18n";
import "../index.css";
import "./fixture.css";
import App from "../App.tsx";
import { AppServicesContext, type AppServices } from "../app/services";
import { FixtureBackend } from "./fixtureBackend";
import { FixturePanel } from "./FixturePanel";

function sessionStorageOrNull(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

const backend = new FixtureBackend(sessionStorageOrNull());
const services: AppServices = {
  playerJoin: backend.gateway,
  playerPlay: backend.playGateway,
  hostLive: backend.hostLiveGateway,
};

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AppServicesContext value={services}>
      <App />
    </AppServicesContext>
    <FixturePanel backend={backend} />
  </StrictMode>
);

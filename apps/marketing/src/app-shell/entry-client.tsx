import type React from "react";
import ReactDOM from "react-dom/client";
import { HelmetProvider } from "react-helmet-async";
import { BrowserRouter } from "react-router-dom";
import { ScrollManager } from "./ScrollManager";

export interface ClientEntryConfig {
  App: React.ComponentType;
  providers?: Array<React.ComponentType<{ children: React.ReactNode }>>;
}

export function createClientEntry(config: ClientEntryConfig): void {
  const { App, providers = [] } = config;

  const container = document.getElementById("root");
  if (!container) {
    throw new Error("The page has no #root element to hydrate.");
  }

  let WrappedApp: React.ReactNode = <App />;
  for (const Provider of [...providers].reverse()) {
    WrappedApp = <Provider>{WrappedApp}</Provider>;
  }

  const fullTree = (
    <HelmetProvider>
      <BrowserRouter>
        <ScrollManager />
        {WrappedApp}
      </BrowserRouter>
    </HelmetProvider>
  );

  if (import.meta.env.PROD) {
    ReactDOM.hydrateRoot(container, fullTree);
  } else {
    ReactDOM.createRoot(container).render(fullTree);
  }
}

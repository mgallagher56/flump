import i18next from "i18next";
import Backend from "i18next-http-backend";
import { StrictMode, startTransition } from "react";
import { hydrateRoot } from "react-dom/client";
import { I18nextProvider, initReactI18next } from "react-i18next";
import { HydratedRouter } from "react-router/dom";

import i18n from "./i18n";
import { NonceProvider, readNonceFromDom } from "./security/nonce";
import { startVisitCounting } from "./services/analytics";
import { hydrationHolds } from "./utils/holdHydration";
import { scheduleHydration } from "./utils/scheduleHydration";

type ClientEnv = { SENTRY_DSN?: string; SENTRY_ENVIRONMENT?: string; SENTRY_RELEASE?: string };

declare global {
  interface Window {
    /** Written by the root document's inline script (root.tsx); public values only. */
    ENV?: ClientEnv;
  }
}

// Set once the lazy Sentry module has loaded; stays undefined (and no SDK is fetched) without a DSN.
let captureClientError: ((error: unknown) => void) | undefined;

async function startSentry(): Promise<void> {
  const env = window.ENV;
  if (!env?.SENTRY_DSN) {
    return;
  }
  try {
    const sentry = await import("./observability/sentry.client");
    if (sentry.init(env)) {
      captureClientError = sentry.captureClientError;
    }
  } catch {
    // Error reporting must never stop the app from hydrating.
  }
}

async function hydrate(): Promise<void> {
  if (!i18next.isInitialized) {
    await i18next
      .use(initReactI18next)
      .use(Backend)
      .init({
        ...i18n,
        ns: i18n.ns,
        backend: { loadPath: "/locales/{{lng}}/{{ns}}.json" },
      });
  }

  // Code the server's page needs to hydrate in one pass, already on its way (the side menu).
  await hydrationHolds();

  // Not awaited: error reporting must never delay hydration.
  void startSentry();

  startTransition(() => {
    hydrateRoot(
      document,
      <NonceProvider nonce={readNonceFromDom()}>
        <I18nextProvider i18n={i18next}>
          <StrictMode>
            <HydratedRouter onError={(error) => captureClientError?.(error)} />
          </StrictMode>
        </I18nextProvider>
      </NonceProvider>,
    );
  });
}

// Counting visits: the tracker's hook, before any view is sent. The tracker (a deferred script,
// only on the page when configured) sends nothing by itself; the root sends each page view
// (`useCountPageViews` in root.tsx), so without this bundle nothing is counted.
startVisitCounting();

scheduleHydration(window, () => void hydrate());

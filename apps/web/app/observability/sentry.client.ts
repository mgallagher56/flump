import { PRIVATE_DATA_COLLECTION, scrubBreadcrumb } from "@flump/observability";
import { setFigureWorkingHiddenReporter } from "@repo/ui";
import type { FigureWorkingHiddenReport } from "@repo/ui";
import * as Sentry from "@sentry/react";
import { isRouteErrorResponse } from "react-router";
import { beforeSend } from "./withhold";

/**
 * Loaded only through a dynamic import from entry.client.tsx when `window.ENV.SENTRY_DSN` is set,
 * so no SDK code is downloaded without a DSN. No tracing, no replay, no feedback, no session
 * tracking, and no HttpContext (it would add the page URL and referrer to every event).
 */
const ALLOWED_INTEGRATIONS = new Set([
  "EventFilters",
  "FunctionToString",
  "BrowserApiErrors",
  "GlobalHandlers",
  "LinkedErrors",
  "Dedupe",
]);

export const DENY_URLS: Array<RegExp> = [
  /^chrome:\/\//i,
  /^chrome-extension:\/\//i,
  /^moz-extension:\/\//i,
  /^safari-(web-)?extension:\/\//i,
  /^edge-extension:\/\//i,
];

export interface ClientSentryEnv {
  SENTRY_DSN?: string;
  SENTRY_ENVIRONMENT?: string;
  SENTRY_RELEASE?: string;
}

/** Initialises Sentry in the browser. Returns false (and does nothing) without a DSN. */
export function init(env: ClientSentryEnv | undefined): boolean {
  const dsn = env?.SENTRY_DSN?.trim();
  if (!dsn) {
    return false;
  }

  Sentry.init({
    dsn,
    environment: env?.SENTRY_ENVIRONMENT || "unknown",
    release: env?.SENTRY_RELEASE || undefined,
    // v11 removed `sendDefaultPii`; `dataCollection` replaces it (see `@sentry/core` 11.11.0 `datacollection.d.ts` and `resolveDataCollectionOptions`).
    // Every v11 default is ON, so every category is switched off explicitly:
    // user/IP, cookies, headers, bodies, query strings, local variables, DB and queue data, AI/GraphQL/MCP content.
    dataCollection: PRIVATE_DATA_COLLECTION,
    tracesSampleRate: 0,
    // v11 defaults to 'stream', which ignores beforeSendTransaction; 'static' keeps that backstop live.
    traceLifecycle: "static",
    beforeSendTransaction: () => null,
    attachStacktrace: false,
    maxBreadcrumbs: 30,
    denyUrls: DENY_URLS,
    defaultIntegrations: false,
    integrations: [
      ...Sentry.getDefaultIntegrations({}).filter((i) => ALLOWED_INTEGRATIONS.has(i.name)),
      // v11 moved console breadcrumbs into the separate `Console` integration, which is not allow-listed.
      Sentry.breadcrumbsIntegration({
        dom: false,
        sentry: false,
        fetch: true,
        xhr: true,
        history: true,
      }),
    ],
    beforeSend: beforeSend as never,
    beforeBreadcrumb: scrubBreadcrumb as never,
  });
  setFigureWorkingHiddenReporter(captureFigureWorkingHidden);
  return true;
}

/**
 * Reports a route or render error caught by React Router's `onError`. A route error response below
 * 500 is control flow (a refused or missing page) and is ignored, unless React Router made it
 * itself for a fault in the app, such as a post to a route with no action. Of the rest only the
 * status is sent, as a tag because messages are withheld, and never the payload, which can hold the
 * person's own details.
 */
export function captureClientError(error: unknown): void {
  if (!isRouteErrorResponse(error)) {
    Sentry.captureException(error);
    return;
  }
  const appFault = "internal" in error && error.internal === true && error.status !== 404;
  if (error.status >= 500 || appFault) {
    Sentry.captureException(new Error("Thrown Response"), {
      tags: { response_status: String(error.status) },
    });
  }
}

/**
 * Reports a "How this is worked out" working that production hid because its parts did not add up
 * (a builder bug). Only the working's id and the gap's size class are sent, as tags; the error has
 * no figures, and beforeSend withholds its message anyway. Tag keys avoid the scrubber's sensitive
 * words (such as "name", "value" and "amount"), so the tags are kept.
 */
export function captureFigureWorkingHidden(report: FigureWorkingHiddenReport): void {
  const error = new Error("A figure working was hidden because its parts do not add up");
  error.name = "FigureWorkingHidden";
  Sentry.captureException(error, {
    tags: { figure_working: report.workingId, figure_working_gap: report.gap },
  });
}

import type { MiddlewareFunction } from "react-router";
import { withSignInLifetimes } from "~/features/auto-sign-out/webSignIn.server";
import { driveReceiptsConfig } from "~/features/tax/driveReceipts.server";
import { getMarketingUrl } from "~/utils/marketingUrl";
import {
  applyFullCsp,
  formActionOrigins,
  generateNonce,
  humanCheckContext,
  nonceContext,
  sentryConnectOrigin,
  umamiOrigin,
} from "./csp.server";
import { csrfRejection, isOneClickUnsubscribe, isSameOriginRequest } from "./csrf.server";
import { allowGoogleSignInPopup, applyCachePolicy, applySecurityHeaders } from "./headers.server";
import { applyRefreshedCookies } from "./session-cookies.server";

/**
 * Root server middleware (E20-N1). Runs for every document, `.data` and
 * resource-route request: rejects cross-origin unsafe requests with 403 (except the reminder
 * email's RFC 8058 one-click unsubscribe, `isOneClickUnsubscribe`), then stamps the
 * security headers on whatever response comes back (including the 403) and `Cache-Control:
 * no-store` (see `applyCachePolicy`). A session refreshed by a loader
 * or action has its `Set-Cookie` appended here once (E20-N2).
 *
 * Every request gets a fresh nonce in the router context (read by `entry.server.tsx`). HTML
 * responses get the full nonce-bearing `Content-Security-Policy` (enforced since BE-07; it replaces
 * the `frame-ancestors`-only default). `.data` and resource responses have no scripts and keep the
 * default.
 */
export const securityMiddleware: MiddlewareFunction<Response> = async (
  { request, url, context },
  next,
) => {
  if (!isSameOriginRequest(request) && !isOneClickUnsubscribe(request, url)) {
    return applySecurityHeaders(csrfRejection());
  }
  const nonce = generateNonce();
  context.set(nonceContext, nonce);
  const answer = await withSignInLifetimes(request, applyRefreshedCookies(context, await next()));
  const response = applySecurityHeaders(applyCachePolicy(answer));
  if (!/\btext\/html\b/i.test(response.headers.get("Content-Type") ?? "")) {
    return response;
  }
  const umami = umamiOrigin(request.url, process.env);
  const googleDrivePicker = driveReceiptsConfig(process.env) !== null;
  return applyFullCsp(googleDrivePicker ? allowGoogleSignInPopup(response) : response, {
    nonce,
    formActionOrigins: formActionOrigins(process.env, getMarketingUrl(request.url)),
    connectOrigins: [sentryConnectOrigin(process.env), umami].filter(
      (o): o is string => o !== null,
    ),
    scriptOrigins: umami ? [umami] : [],
    upgradeInsecureRequests: process.env.NODE_ENV === "production",
    // Google's Picker origins only while the Drive config is set (see GOOGLE_DRIVE_PICKER_SOURCES).
    // and the opener policy that lets Google's sign-in popup answer (`allowGoogleSignInPopup`).
    googleDrivePicker,
    humanCheck: context.get(humanCheckContext) && response.status < 500,
  });
};

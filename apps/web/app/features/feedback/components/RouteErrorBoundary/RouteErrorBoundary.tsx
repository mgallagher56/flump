import { FEATURE_KEYS, FEATURE_NAME } from "@flump/api-contract";
import type { FeatureKey } from "@flump/api-contract";
import { PageBody } from "@repo/ui";
import { lazy, Suspense } from "react";
import type { ReactElement } from "react";
import { isRouteErrorResponse, useLocation, useRevalidator, useRouteError } from "react-router";
import { forgetRootUserOnAuthError, useRootUser } from "../../../../hooks/useRootUser";
import { BACKEND_ERROR_KINDS } from "../../../../services/backend-error";
import { RouteErrorState } from "../RouteErrorState/RouteErrorState";
import type { RouteErrorStateProps } from "../RouteErrorState/RouteErrorState";
import { boundaryRoot } from "./RouteErrorBoundary.styles";

/**
 * The not-invited page's data actions (download, delete account), loaded only when that page
 * shows. The boundary is in every route's first-load script through the root, and these sections
 * (their dialog, the export download, the delete flow) are drawn for almost no one, so they stay
 * out of it (web weight, 21 Dec 2026).
 */
const NotInvitedDataActions = lazy(async () => ({
  default: (
    await import("~/features/settings/components/NotInvitedDataActions/NotInvitedDataActions")
  ).NotInvitedDataActions,
}));

const ACCOUNT_DETAIL = /^\/app\/accounts\/[^/]+/;

/** Dynamic routes whose segment is always a record id, whatever it looks like. */
const ID_ROUTES: ReadonlyArray<RegExp> = [
  /^(\/app\/accounts\/)[^/]+/,
  /^(\/app\/(?:tax|business)\/receipts\/)[^/]+/,
  /^(\/app\/split-costs\/)[^/]+/,
  // An invite token: a secret, never in a feedback subject whatever it looks like.
  /^(\/invite\/)[^/]+/,
  // A household invitation token (E34 C3) or one for a plan for two: secrets too.
  /^(\/(?:household|plus)\/join\/)[^/]+/,
  // A Split costs share link: a secret too.
  /^(\/split\/)(?!join$)[^/]+/,
];

/**
 * Dynamic routes whose segment is a public slug, never a record id: kept as is even when it mixes
 * letters and digits (`uk-100k-tax-trap-calculator`).
 */
const PUBLIC_SLUG_ROUTES: ReadonlyArray<RegExp> = [/^\/tools\/[a-z0-9-]+$/];

/**
 * A segment that looks like a record id or token: all digits, a UUID, or 8+ characters mixing
 * letters and digits. Plain words (`debt`, `take-home`, a tool slug) are kept.
 */
function looksLikeId(segment: string): boolean {
  if (/^\d+$/.test(segment)) {
    return true;
  }
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(segment)) {
    return true;
  }
  return segment.length >= 8 && /\d/.test(segment) && /^[\w-]+$/.test(segment);
}

/**
 * Strips ids so the feedback subject names the page, not the record. Known id routes are replaced
 * by `:id` whatever the segment looks like; any other id-like segment is replaced too, so a new
 * dynamic route cannot leak its id into the mailto subject.
 */
export function routeKeyFor(pathname: string): string {
  if (PUBLIC_SLUG_ROUTES.some((route) => route.test(pathname))) {
    return pathname;
  }
  const known = ID_ROUTES.reduce((path, route) => path.replace(route, "$1:id"), pathname);
  return known
    .split("/")
    .map((segment) => (segment !== ":id" && looksLikeId(segment) ? ":id" : segment))
    .join("/");
}

/** Safari reports a dropped connection as "Load failed"; Chrome and Firefox mention fetch or network. */
const CONNECTION_FAILURE = /fetch|network|load failed/i;

function kindFromError(error: unknown): RouteErrorStateProps["kind"] {
  // A failed fetch in the browser has no status; show the connection copy, never the message.
  if (error instanceof TypeError && CONNECTION_FAILURE.test(error.message)) {
    return "unavailable";
  }
  if (!isRouteErrorResponse(error)) {
    return "unknown";
  }
  const data: unknown = error.data;
  const kind = typeof data === "object" && data !== null && "kind" in data ? data.kind : undefined;
  const known = BACKEND_ERROR_KINDS.find((backendKind) => backendKind === kind);
  if (known) {
    // A page the user may not open looks exactly like a page that does not exist.
    return known === "forbidden" ? "not-found" : known;
  }
  // A bare 404 (the catch-all splat route) is a missing page, not an unknown failure.
  return error.status === 404 ? "not-found" : "unknown";
}

/** Only an explicit `false` from the server hides the download (unknown: offered). */
function offerDownloadFrom(error: unknown): boolean {
  if (!isRouteErrorResponse(error)) {
    return true;
  }
  const data: unknown = error.data;
  const offer =
    typeof data === "object" && data !== null && "offerDataDownload" in data
      ? data.offerDataDownload
      : undefined;
  return offer !== false;
}

/** The area a not-found page is coming soon in (rollout flags), when the gate said so. */
function comingSoonFrom(error: unknown): FeatureKey | undefined {
  if (!isRouteErrorResponse(error)) {
    return undefined;
  }
  const data: unknown = error.data;
  const area =
    typeof data === "object" && data !== null && "comingSoon" in data ? data.comingSoon : undefined;
  return FEATURE_KEYS.find((key) => key === area);
}

/** Whether the gate said the area is closed by the person's country, not only for now. */
function isUkOnly(error: unknown): boolean {
  const data: unknown = isRouteErrorResponse(error) ? error.data : undefined;
  return typeof data === "object" && data !== null && "ukOnly" in data && data.ukOnly === true;
}

/**
 * The status shown under the copy. A forbidden page is shown as not found, so it must not reveal
 * its real 403 either; it reports the 404 it is pretending to be.
 */
function statusFor(error: unknown, kind: RouteErrorStateProps["kind"]): number | undefined {
  if (!isRouteErrorResponse(error)) {
    return undefined;
  }
  return kind === "not-found" ? 404 : error.status;
}

export interface RouteErrorBoundaryProps {
  /**
   * The boundary replaces the route, and with it the route's PageHeader h1; the app shell has no
   * h1 of its own, so the error heading is the page h1 by default.
   */
  headingLevel?: "h1" | "h2";
  /**
   * The root boundary draws the not-invited page itself. Every other boundary passes a
   * not-invited error up to it, so the page never shows inside the app chrome (for example when an
   * invite is withdrawn while the app is open and a client navigation is refused).
   */
  isRoot?: boolean;
}

/** Shared route ErrorBoundary: reads the thrown payload and never renders raw error messages. */
export function RouteErrorBoundary({
  headingLevel = "h1",
  isRoot = false,
}: RouteErrorBoundaryProps = {}): ReactElement {
  const error = useRouteError();
  if (!isRoot && kindFromError(error) === "not-invited") {
    throw error;
  }
  const revalidator = useRevalidator();
  const { pathname } = useLocation();
  // Signed-out visitors have no dashboard, so the home link gets a neutral label for them.
  forgetRootUserOnAuthError(error);
  const signedIn = Boolean(useRootUser());
  const kind = kindFromError(error);
  const comingSoon = kind === "not-found" ? comingSoonFrom(error) : undefined;
  const onAccountDetail = ACCOUNT_DETAIL.test(pathname) && comingSoon === undefined;

  return (
    // PageBody's gutters, the same as every page and the account-deleted card (P36, P76).
    <PageBody className={boundaryRoot()}>
      <RouteErrorState
        comingSoonArea={comingSoon === undefined ? undefined : FEATURE_NAME[comingSoon]}
        ukOnly={comingSoon !== undefined && isUkOnly(error)}
        kind={kind}
        status={statusFor(error, kind)}
        headingLevel={headingLevel}
        onRetry={() => void revalidator.revalidate()}
        retrying={revalidator.state === "loading"}
        routeKey={routeKeyFor(pathname)}
        primaryHref={onAccountDetail ? "/app/accounts" : "/"}
        primaryLabel={
          onAccountDetail ? "Back to accounts" : signedIn ? "Back to home" : "Go to the home page"
        }
      />
      {/* A removed member can still download or delete their data (UK GDPR access and erasure). */}
      {kind === "not-invited" ? (
        <Suspense fallback={null}>
          <NotInvitedDataActions offerDownload={offerDownloadFrom(error)} />
        </Suspense>
      ) : null}
    </PageBody>
  );
}

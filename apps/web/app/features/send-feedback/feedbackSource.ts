import { FEEDBACK_SOURCE_MAX } from "@flump/api-contract";
import { routeKeyFor } from "~/features/feedback/components/RouteErrorBoundary/RouteErrorBoundary";

/** Sent when the page cannot be named (a path with no usable segment). */
export const FALLBACK_FEEDBACK_SOURCE = "app";

/**
 * The page a note was sent from, as the short source key the API takes (`app.budget`,
 * `app.accounts.id`). Ids and tokens are replaced first (`routeKeyFor`), so a record id never
 * leaves the browser; the query string and hash are never read. Only letters, digits, dots,
 * underscores and hyphens are kept, and the key starts with a letter.
 */
export function feedbackSource(pathname: string): string {
  const key = routeKeyFor(pathname)
    .split("/")
    .map((segment) => segment.replace(/^:/, "").replaceAll(/[^A-Za-z0-9_-]/g, ""))
    .filter((segment) => segment !== "")
    .join(".")
    .replace(/^[^A-Za-z]+/, "")
    .slice(0, FEEDBACK_SOURCE_MAX)
    .replace(/[._-]+$/, "");
  return key === "" ? FALLBACK_FEEDBACK_SOURCE : key;
}

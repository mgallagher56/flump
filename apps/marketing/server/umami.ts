import { SITE_ORIGINS } from "@flump/business-details";
import { parseUmamiConfig, umamiScriptAttributes } from "@repo/ui/analytics";
import type { UmamiConfig } from "@repo/ui/analytics";

type Env = Record<string, string | undefined>;

/**
 * Counting visits with Flump's own Umami (runbook `docs/runbooks/umami.md`). Off unless
 * `UMAMI_URL` is an https origin and `UMAMI_SITE_ID` a UUID: then no script tag, no CSP change and
 * nothing sent. Read at boot by the server and at build time by the static site.
 */
export const marketingUmamiConfig = (env: Env): UmamiConfig | null =>
  parseUmamiConfig(env.UMAMI_URL, env.UMAMI_SITE_ID);

/** The host names Umami counts: the marketing site's own, with and without `www.`. */
export function marketingUmamiDomains(origin: string = SITE_ORIGINS.marketing): Array<string> {
  const host = new URL(origin).hostname.replace(/^www\./, "");
  return [host, `www.${host}`];
}

const escapeAttr = (value: string) =>
  value.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");

/**
 * The script tag for `<head>`, or "" when counting is off. Deferred, so it runs after the page is
 * parsed and before the page finishes loading, when the site's own bundle has already defined the
 * `data-before-send` hook (`src/utils/visitCounting.ts`). External, so no inline-script hash.
 */
export function umamiScriptTag(config: UmamiConfig | null): string {
  if (!config) {
    return "";
  }
  const attrs = umamiScriptAttributes(config, marketingUmamiDomains())
    .map(([name, value]) => `${name}="${escapeAttr(value)}"`)
    .join(" ");
  return `<script defer ${attrs}></script>`;
}

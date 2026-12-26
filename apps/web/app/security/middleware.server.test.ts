// @vitest-environment node
// happy-dom's Request drops forbidden headers such as Sec-Fetch-Site; Node's keeps them.
import { createRequestHandler, RouterContextProvider } from "react-router";
import type { ActionFunctionArgs, ServerBuild } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import { humanCheckContext, nonceContext } from "./csp.server";
import { NON_DOCUMENT_CSP } from "./headers.server";
import { securityMiddleware } from "./middleware.server";
import { recordRefreshedCookies } from "./session-cookies.server";

type Args = Parameters<typeof securityMiddleware>[0];

function run(
  request: Request,
  next: () => Promise<Response>,
  context: object = new RouterContextProvider(),
) {
  const args = { request, params: {}, context } as unknown as Args;
  return securityMiddleware(args, next) as Promise<Response>;
}

const ok = () =>
  Promise.resolve(new Response("<html></html>", { headers: { "Content-Type": "text/html" } }));
const APP = "https://app.flump.test";

/** The policy of a page whose loader did or did not ask for the human check. */
const policyOf = async (isAsked: boolean, status = 200) => {
  const context = new RouterContextProvider();
  const next = async () => {
    context.set(humanCheckContext, isAsked);
    return new Response("<html></html>", {
      status,
      headers: { "Content-Type": "text/html" },
    });
  };
  const response = await run(new Request(`${APP}/sign-in`), next, context);
  return response.headers.get("content-security-policy");
};

/** A mail provider's RFC 8058 one-click POST: a form body and no Origin header. */
const oneClick = (path: string) =>
  new Request(`${APP}${path}`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: "List-Unsubscribe=One-Click",
  });

const proxied = () =>
  Promise.resolve(new Response("{}", { headers: { "Cache-Control": "no-store" } }));

const weak = () =>
  Promise.resolve(new Response("{}", { headers: { "Cache-Control": "public, max-age=600" } }));

const own = () =>
  Promise.resolve(
    new Response("ok", { headers: { "Set-Cookie": "a=1", "Cache-Control": "private" } }),
  );

const data = () =>
  Promise.resolve(new Response("[]", { headers: { "Content-Type": "text/x-script" } }));

describe("securityMiddleware", () => {
  it("sets the headers on a document response", async () => {
    const res = await run(new Request(`${APP}/app`), ok);
    expect(res.headers.get("x-frame-options")).toBe("DENY");
    // A document's CSP is the full enforced policy, which carries frame-ancestors itself.
    expect(res.headers.get("content-security-policy")).toContain("frame-ancestors 'none'");
    expect(res.headers.get("strict-transport-security")).toBe(
      "max-age=31536000; includeSubDomains",
    );
    expect(res.headers.get("cross-origin-opener-policy")).toBe("same-origin");
  });

  it("sets the headers on a .data response", async () => {
    const res = await run(new Request(`${APP}/app.data`), data);
    expect(res.headers.get("content-type")).toBe("text/x-script");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("permissions-policy")).toContain("camera=()");
  });

  it("sends no-store on authenticated and personal-data routes", async () => {
    for (const path of [
      "/",
      "/app",
      "/app/profile.data",
      "/app/onboarding",
      "/callback",
      "/logout",
    ]) {
      const res = await run(new Request(`${APP}${path}`), ok);
      expect(res.headers.get("cache-control"), path).toBe("no-store");
      expect(res.headers.get("pragma"), path).toBe("no-cache");
    }
  });

  it("sends no-store on /tools and /tools.data for a signed-in cookie request", async () => {
    // The pay rise calculator is personal when signed in (the household's Child Benefit answer,
    // E34 C6), so it is named here: its document and data must never be cached.
    for (const path of [
      "/tools",
      "/tools.data",
      "/tools/mortgage",
      "/tools/mortgage.data",
      "/tools/uk-pay-rise-take-home-calculator",
      "/tools/uk-pay-rise-take-home-calculator.data",
    ]) {
      const res = await run(
        new Request(`${APP}${path}`, { headers: { cookie: "__Host-wos-session=abc" } }),
        ok,
      );
      expect(res.headers.get("cache-control"), path).toBe("no-store");
    }
  });

  it("sends no-store on anonymous /tools too (no public-cacheable routes)", async () => {
    const res = await run(new Request(`${APP}/tools`), ok);
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("sends no-store on a response that sets a cookie, via refresh or the route itself", async () => {
    const context = new RouterContextProvider();
    recordRefreshedCookies(context, { "Set-Cookie": "__Host-wos-session=n; Path=/; Secure" });
    const refreshed = await run(new Request(`${APP}/tools`), ok, context);
    expect(refreshed.headers.get("cache-control")).toBe("no-store");
    expect((await run(new Request(`${APP}/x`), own)).headers.get("cache-control")).toBe("no-store");
  });

  it("overrides a weak route Cache-Control and keeps the API proxy's no-store", async () => {
    const res = await run(new Request(`${APP}/tools`), weak);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const api = await run(new Request(`${APP}/api/accounts`), proxied);
    expect(api.headers.get("cache-control")).toBe("no-store");
  });

  it("sends no-store on the 403 CSRF rejection", async () => {
    const rejected = await run(
      new Request(`${APP}/logout`, { method: "POST", headers: { origin: "https://evil.example" } }),
      ok,
    );
    expect(rejected.headers.get("cache-control")).toBe("no-store");
  });

  it("leaves GET unaffected without Origin (callback and OAuth redirects)", async () => {
    const next = vi.fn(ok);
    const res = await run(new Request(`${APP}/callback?code=x`), next);
    expect(res.status).toBe(200);
    expect(next).toHaveBeenCalledOnce();
  });

  it("rejects a foreign-Origin POST with 403 and does not call next", async () => {
    const next = vi.fn(ok);
    const res = await run(
      new Request(`${APP}/logout`, { method: "POST", headers: { origin: "https://evil.example" } }),
      next,
    );
    expect(res.status).toBe(403);
    expect(res.headers.get("x-frame-options")).toBe("DENY");
    expect(next).not.toHaveBeenCalled();
  });

  it("passes a same-origin POST (Origin), as logout does", async () => {
    const res = await run(
      new Request(`${APP}/logout`, { method: "POST", headers: { origin: APP } }),
      ok,
    );
    expect(res.status).toBe(200);
  });

  it("passes a same-origin POST (Sec-Fetch-Site), as the /api proxy does", async () => {
    const res = await run(
      new Request(`${APP}/api/accounts`, {
        method: "POST",
        headers: { "sec-fetch-site": "same-origin" },
      }),
      ok,
    );
    expect(res.status).toBe(200);
  });

  it("rejects a POST with neither Origin nor Sec-Fetch-Site", async () => {
    const res = await run(new Request(`${APP}/logout`, { method: "POST" }), ok);
    expect(res.status).toBe(403);
  });

  it("passes a mail provider's RFC 8058 one-click unsubscribe POST, with no Origin, to its page only", async () => {
    const next = vi.fn(ok);
    expect((await run(oneClick("/email/unsubscribe?token=abc"), next)).status).toBe(200);
    expect(next).toHaveBeenCalledOnce();
    expect((await run(oneClick("/logout?token=abc"), ok)).status).toBe(403);
    expect((await run(oneClick("/email/unsubscribe"), ok)).status).toBe(403);
  });
});

const html = () =>
  Promise.resolve(new Response("<html></html>", { headers: { "Content-Type": "text/html" } }));

const other = () =>
  Promise.resolve(new Response("ok", { headers: { "Set-Cookie": "flump_has_session=1" } }));

const redirect = () =>
  Promise.resolve(new Response(null, { status: 302, headers: { Location: "/app" } }));

describe("securityMiddleware session refresh cookies (E20-N2)", () => {
  const NEW = "__Host-wos-session=new; Path=/; Secure; HttpOnly";

  it("appends the refreshed Set-Cookie exactly once, with the security headers", async () => {
    const context = new RouterContextProvider();
    recordRefreshedCookies(context, new Headers({ "Set-Cookie": NEW }));
    recordRefreshedCookies(context, new Headers({ "Set-Cookie": NEW }));
    const res = await run(new Request(`${APP}/app`), ok, context);
    expect(res.headers.getSetCookie()).toEqual([NEW]);
    expect(res.headers.get("x-frame-options")).toBe("DENY");
  });

  it("forwards on redirects and resource-route responses", async () => {
    const context = new RouterContextProvider();
    recordRefreshedCookies(context, { "Set-Cookie": NEW });
    const res = await run(new Request(`${APP}/api/accounts`), redirect, context);
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/app");
    expect(res.headers.getSetCookie()).toEqual([NEW]);
  });

  it("does not overwrite a response that already sets the session cookie (logout, proxy)", async () => {
    const context = new RouterContextProvider();
    recordRefreshedCookies(context, { "Set-Cookie": NEW });
    const destroyed = "__Host-wos-session=; Max-Age=0; Path=/";
    const logout = () =>
      Promise.resolve(
        new Response(null, {
          status: 302,
          headers: [["Set-Cookie", destroyed]] as Array<[string, string]>,
        }),
      );
    const res = await run(
      new Request(`${APP}/logout`, { method: "POST", headers: { origin: APP } }),
      logout,
      context,
    );
    expect(res.headers.getSetCookie()).toEqual([destroyed]);
  });

  it("keeps other cookies the response sets and adds only the session cookie", async () => {
    const context = new RouterContextProvider();
    recordRefreshedCookies(context, { "Set-Cookie": NEW });
    const res = await run(new Request(`${APP}/app`), other, context);
    expect(res.headers.getSetCookie()).toEqual(["flump_has_session=1", NEW]);
  });

  it("keeps one cookie per name when several loaders refresh (last wins)", async () => {
    const context = new RouterContextProvider();
    recordRefreshedCookies(context, { "Set-Cookie": "wos-session=a; Path=/" });
    recordRefreshedCookies(context, { "Set-Cookie": "wos-session=b; Path=/" });
    const res = await run(new Request(`${APP}/app`), ok, context);
    expect(res.headers.getSetCookie()).toEqual(["wos-session=b; Path=/"]);
  });

  it("does not leak cookies between requests", async () => {
    recordRefreshedCookies({}, { "Set-Cookie": NEW });
    const res = await run(new Request(`${APP}/app`), ok, new RouterContextProvider());
    expect(res.headers.getSetCookie()).toEqual([]);
  });

  describe("full CSP, enforced (E20-N11, BE-07 M8)", () => {
    it("enforces one full CSP with the request nonce in place of the frame-ancestors default", async () => {
      const context = new RouterContextProvider();
      const res = await run(new Request(`${APP}/app`), html, context);
      const nonce = context.get(nonceContext);
      expect(nonce).toMatch(/^[A-Za-z0-9_-]{22}$/);
      const policy = res.headers.get("content-security-policy") ?? "";
      expect(policy).toContain(`script-src 'self' 'nonce-${nonce}'`);
      expect(policy).toContain("report-uri /csp-report");
      expect(policy).toContain("report-to csp-endpoint");
      expect(policy).toContain("frame-ancestors 'none'");
      expect(res.headers.has("content-security-policy-report-only")).toBe(false);
      expect(res.headers.get("reporting-endpoints")).toBe('csp-endpoint="/csp-report"');
    });

    it("uses a different nonce on every request", async () => {
      const a = new RouterContextProvider();
      const b = new RouterContextProvider();
      await run(new Request(`${APP}/app`), html, a);
      await run(new Request(`${APP}/app`), html, b);
      expect(a.get(nonceContext)).not.toBe(b.get(nonceContext));
    });

    it("allows the WorkOS and marketing origins in form-action", async () => {
      const res = await run(new Request(`${APP}/app`), html);
      const policy = res.headers.get("content-security-policy") ?? "";
      expect(policy).toMatch(/form-action 'self' https:\/\/api\.workos\.com https?:\/\/[^;*]+;/);
    });

    it("allows only the exact Sentry ingest origin from SENTRY_DSN in connect-src", async () => {
      vi.stubEnv("SENTRY_DSN", "https://pubkey@o123.ingest.de.sentry.io/456");
      try {
        const res = await run(new Request(`${APP}/app`), html);
        const policy = res.headers.get("content-security-policy") ?? "";
        expect(policy).toContain("connect-src 'self' https://o123.ingest.de.sentry.io;");
        expect(policy).not.toContain("*");
        expect(policy).not.toContain("pubkey");
      } finally {
        vi.unstubAllEnvs();
      }
    });

    it("omits any Sentry connect-src entry without a valid DSN", async () => {
      vi.stubEnv("SENTRY_DSN", "");
      try {
        const res = await run(new Request(`${APP}/app`), html);
        expect(res.headers.get("content-security-policy")).toContain("connect-src 'self';");
      } finally {
        vi.unstubAllEnvs();
      }
    });

    it("adds the Umami origin to script-src and connect-src only when counting visits is set", async () => {
      vi.stubEnv("SENTRY_DSN", "");
      vi.stubEnv("UMAMI_URL", "https://stats.flump.io");
      vi.stubEnv("UMAMI_APP_ID", "b59e9c65-ae32-47f1-8400-119fcf4861c4");
      try {
        const on = (await run(new Request(`${APP}/app`), html)).headers.get(
          "content-security-policy",
        );
        expect(on).toMatch(/script-src 'self' https:\/\/stats\.flump\.io 'nonce-[^']+';/);
        expect(on).toContain("connect-src 'self' https://stats.flump.io;");
        vi.stubEnv("UMAMI_APP_ID", "not-a-uuid");
        const off = (await run(new Request(`${APP}/app`), html)).headers.get(
          "content-security-policy",
        );
        expect(off).not.toContain("stats.flump.io");
      } finally {
        vi.unstubAllEnvs();
      }
    });

    it("leaves the Umami origin out when the tag is not rendered for this host", async () => {
      vi.stubEnv("SENTRY_DSN", "");
      vi.stubEnv("UMAMI_URL", "https://stats.flump.io");
      vi.stubEnv("UMAMI_APP_ID", "b59e9c65-ae32-47f1-8400-119fcf4861c4");
      try {
        // A host that is not a plain name: `appUmamiScript` renders no tag, so nothing widens.
        const res = await run(new Request("http://[::1]:3000/app"), html);
        expect(res.headers.get("content-security-policy")).not.toContain("stats.flump.io");
      } finally {
        vi.unstubAllEnvs();
      }
    });

    it("lets Cloudflare's human check into a page that asked for it, and no error page", async () => {
      expect(await policyOf(false)).not.toContain("cloudflare");
      expect(await policyOf(true)).toContain("https://challenges.cloudflare.com");
      expect(await policyOf(true, 500)).not.toContain("cloudflare");
    });

    it("adds Google's Drive Picker sources and popup opener policy only while all three Drive values are set", async () => {
      // Sample values of the shapes Google gives, built at run time.
      const clientId = ["1234", "sample.apps.googleusercontent.com"].join("-");
      const apiKey = ["sample", "picker", "key", "0123456789"].join("-");
      vi.stubEnv("GOOGLE_DRIVE_CLIENT_ID", clientId);
      vi.stubEnv("GOOGLE_PICKER_API_KEY", apiKey);
      vi.stubEnv("GOOGLE_CLOUD_PROJECT_NUMBER", "123456789012");
      try {
        const on = await run(new Request(`${APP}/app`), html);
        const policy = on.headers.get("content-security-policy") ?? "";
        expect(policy).toContain("https://accounts.google.com/gsi/client https://apis.google.com");
        expect(policy).toContain(
          "frame-src 'self' https://docs.google.com https://accounts.google.com",
        );
        expect(policy).toContain("https://www.googleapis.com https://accounts.google.com");
        // Google's sign-in popup hands the token back through window.opener.
        expect(on.headers.get("cross-origin-opener-policy")).toBe("same-origin-allow-popups");
        const notHtml = await run(new Request(`${APP}/app.data`), data);
        expect(notHtml.headers.get("cross-origin-opener-policy")).toBe("same-origin");
        vi.stubEnv("GOOGLE_CLOUD_PROJECT_NUMBER", "");
        const off = await run(new Request(`${APP}/app`), html);
        const without = off.headers.get("content-security-policy") ?? "";
        expect(without).not.toContain("google");
        expect(without).not.toContain("frame-src");
        expect(off.headers.get("cross-origin-opener-policy")).toBe("same-origin");
      } finally {
        vi.unstubAllEnvs();
      }
    });

    it("skips non-document responses", async () => {
      const res = await run(new Request(`${APP}/app.data`), data);
      expect(res.headers.get("content-security-policy")).toBe(NON_DOCUMENT_CSP);
      expect(res.headers.has("reporting-endpoints")).toBe(false);
    });

    it("adds upgrade-insecure-requests in production only", async () => {
      vi.stubEnv("NODE_ENV", "production");
      try {
        const res = await run(new Request(`${APP}/app`), html);
        expect(res.headers.get("content-security-policy")).toContain("upgrade-insecure-requests");
      } finally {
        vi.unstubAllEnvs();
      }
      const dev = await run(new Request(`${APP}/app`), html);
      expect(dev.headers.get("content-security-policy")).not.toContain("upgrade-insecure-requests");
    });

    it("reports only (enforced default kept) with CSP_REPORT_ONLY=true", async () => {
      vi.stubEnv("CSP_REPORT_ONLY", "true");
      try {
        const res = await run(new Request(`${APP}/app`), html);
        expect(res.headers.get("content-security-policy")).toBe("frame-ancestors 'none'");
        expect(res.headers.get("content-security-policy-report-only")).toContain("'nonce-");
      } finally {
        vi.unstubAllEnvs();
      }
    });

    it("does not add it to the CSRF rejection", async () => {
      const res = await run(new Request(`${APP}/logout`, { method: "POST" }), html);
      expect(res.status).toBe(403);
      expect(res.headers.get("content-security-policy")).toBe(NON_DOCUMENT_CSP);
    });
  });

  it("preserves body and status", async () => {
    const context = new RouterContextProvider();
    recordRefreshedCookies(context, { "Set-Cookie": NEW });
    const res = await run(
      new Request(`${APP}/app`),
      () => Promise.resolve(new Response("body", { status: 201 })),
      context,
    );
    expect(res.status).toBe(201);
    expect(await res.text()).toBe("body");
  });
});

type ServerRoute = ServerBuild["routes"][string];

/** The route paths whose action ran, as each action saw its own request's path. */
const actionsRun: Array<string> = [];

function recordAction(args: ActionFunctionArgs) {
  actionsRun.push(args.url.pathname);
  return { ok: true };
}

function serverRoute(
  id: string,
  path: string,
  module: Omit<ServerRoute["module"], "default">,
): ServerRoute {
  return {
    id,
    path,
    parentId: id === "root" ? undefined : "root",
    module: { default: () => null, ...module },
  };
}

/** A minimal server build: the real root middleware over two routes that each have an action. */
const dataBuild: ServerBuild = {
  entry: { module: { default: () => new Response("rendered") } },
  routes: {
    root: serverRoute("root", "", { middleware: [securityMiddleware] }),
    unsubscribe: serverRoute("unsubscribe", "email/unsubscribe", { action: recordAction }),
    logout: serverRoute("logout", "logout", { action: recordAction }),
  },
  assets: { version: "test", entry: { module: "", imports: [] }, routes: {}, url: "" },
  publicPath: "/",
  assetsBuildDirectory: "",
  future: {},
  ssr: true,
  isSpaMode: false,
  prerender: [],
  routeDiscovery: { mode: "initial", manifestPath: "/__manifest" },
};

/**
 * Through React Router's own request handler, as the server runs it: a `.data` request reaches the
 * root middleware raw, with its page's location in `url`, which the CSRF check reads. So a
 * one-click POST to `/email/unsubscribe.data?token=...` is checked as `/email/unsubscribe?token=...`
 * and let through to that route's action, the same action the page's own POST reaches. Any other
 * route's `.data` POST stays checked.
 */
describe("securityMiddleware behind React Router's handler: .data requests", () => {
  const handle = createRequestHandler(dataBuild, "production");

  it("lets a one-click POST to /email/unsubscribe.data reach only that route's action, as its page", async () => {
    actionsRun.length = 0;
    const res = await handle(oneClick("/email/unsubscribe.data?token=abc"));
    expect(res.status).toBe(200);
    expect(actionsRun).toEqual(["/email/unsubscribe"]);
  });

  it("refuses the same POST to another route's .data, or with no token, with 403 before any action", async () => {
    actionsRun.length = 0;
    expect((await handle(oneClick("/logout.data?token=abc"))).status).toBe(403);
    expect((await handle(oneClick("/email/unsubscribe.data"))).status).toBe(403);
    expect(actionsRun).toEqual([]);
  });
});

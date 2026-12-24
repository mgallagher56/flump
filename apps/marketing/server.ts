import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { assertLaunchReady } from "@flump/business-details";
import { previewGateMiddleware } from "@flump/business-details/preview-gate";
import express from "express";
import rateLimit from "express-rate-limit";
// Type only: vite is a devDependency, loaded lazily in development so the production image
// (a production-only install) never needs it.
import type { ViteDevServer } from "vite";
import { brandBookRouter } from "./server/brandBook";
import { applyServerHardening } from "./server/hardening";
import { provideOpenAreas } from "./server/openAreas";
import { registerOps } from "./server/ops";
import { fontPreloadLinks, pagePreloadLinks } from "./server/pageChunks";
import type { BuildManifest } from "./server/pageChunks";
import { pageRateLimit } from "./server/rateLimit";
import { redirectMiddleware } from "./server/redirects";
import { pageDocument } from "./server/renderPage";
import type { RenderOutput } from "./server/renderPage";
import {
  buildCsp,
  genericServerError,
  resolveAppUrl,
  securityHeaders,
  setStaticCacheHeaders,
} from "./server/security";
import { marketingUmamiConfig, umamiScriptTag } from "./server/umami";
import { pageForPath, pageSource } from "./src/pageSet";

const __dirname = import.meta.dirname;

async function createServer() {
  // Public launch (indexing allowed) must not boot with placeholder business details.
  assertLaunchReady(process.env);
  const app = express();
  applyServerHardening(app);
  const isProd = process.env.NODE_ENV === "production";
  // The areas the bundles were built with. Development serves the source with none read.
  if (isProd) {
    provideOpenAreas();
  }
  // Railway terminates TLS one hop in front; needed so req.ip is the client, not the proxy.
  if (isProd) {
    app.set("trust proxy", 1);
  }
  // Resolved once at boot. SSR reads it through getAppUrl() (process.env.VITE_APP_URL).
  const resolvedAppUrl = resolveAppUrl();
  process.env.VITE_APP_URL = resolvedAppUrl;
  // Counting visits (server/umami.ts): off unless UMAMI_URL and UMAMI_SITE_ID are both valid.
  const umami = marketingUmamiConfig(process.env);
  const umamiScript = umamiScriptTag(umami);

  // Security Headers Middleware
  app.use((_req, res, next) => {
    let nonce: string | undefined;
    if (isProd) {
      nonce = crypto.randomBytes(16).toString("base64");
      res.locals.nonce = nonce;
    }
    for (const [name, value] of Object.entries(
      securityHeaders(buildCsp({ isProd, nonce, umamiOrigin: umami?.origin })),
    )) {
      res.setHeader(name, value);
    }

    next();
  });

  // Pre-launch password (SITE_PREVIEW_PASSWORD). After the security headers so the 401 carries
  // them, before everything else so no page, asset or redirect is served without it.
  app.use(previewGateMiddleware(process.env));

  // Ops routes (/healthz, /robots.txt) and the noindex header come after the security headers
  // (so they get HSTS, nosniff etc.) but MUST stay before vite middlewares, sirv and the SPA
  // catch-all, or the catch-all serves HTML for them.
  registerOps(app);

  // 301s from old addresses (E42: /mcp to the AI connection page). After the security headers so
  // each redirect carries them, before vite and SSR so an old address is never rendered.
  // Development and production alike.
  app.use(redirectMiddleware());

  // Each page is its own chunk (src/lazyPages.tsx). In production the server preloads the requested
  // page's chunk, read from the client build's manifest, so hydration needs no second round trip.
  const manifest: BuildManifest = isProd
    ? JSON.parse(
        fs.readFileSync(path.resolve(__dirname, "dist/client/.vite/manifest.json"), "utf8"),
      )
    : {};
  // The Latin web font files, preloaded on every page so the text swaps in early (pageChunks.ts).
  // Read once at boot: a build without them stops the server here.
  const fontPreload = isProd ? fontPreloadLinks(manifest) : "";

  let vite: ViteDevServer | undefined;
  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "custom",
    });
    // The unlisted brand book (server/brandBook.ts), read straight from docs/brand in development.
    app.use(
      brandBookRouter({
        dir: path.resolve(__dirname, "../../docs/brand"),
        cacheHtml: false,
      }),
    );
    app.use(vite.middlewares as any);
  } else {
    app.use((await import("compression")).default() as any);
    // The unlisted brand book, copied next to the client build (server/copyBrandBook.ts). Before
    // sirv and the SSR catch-all so it keeps its own noindex header and is never rendered as a page.
    app.use(
      brandBookRouter({
        dir: path.resolve(__dirname, "dist/brand-book"),
        cacheHtml: true,
      }),
    );
    app.use(
      (await import("sirv")).default("dist/client", {
        extensions: [],
        // Keep /.well-known/* reachable (sirv hides dotfiles by default).
        dotfiles: true,
        setHeaders: setStaticCacheHeaders,
      }) as any,
    );
  }

  // Health, ops and static assets are handled above, so only SSR renders are limited.
  app.use(rateLimit(pageRateLimit()));

  app.use(async (req, res) => {
    const url = req.originalUrl;

    try {
      let template: string;
      let render: (url: string) => RenderOutput;
      if (!isProd && vite) {
        template = fs.readFileSync(path.resolve(__dirname, "index.html"), "utf8");
        template = await vite.transformIndexHtml(url, template);
        render = (await vite.ssrLoadModule("/src/entry-server.tsx")).render;
      } else {
        template = fs.readFileSync(path.resolve(__dirname, "dist/client/index.html"), "utf8");
        // @ts-expect-error
        render = (await import("./dist/server/entry-server.js")).render;
      }

      const rendered = render(url);
      // The inline scripts need the CSP nonce in production.
      const html = pageDocument({
        template,
        rendered,
        url,
        appUrl: resolvedAppUrl,
        siteUrl: process.env.SITE_URL,
        fontPreload,
        pagePreload: isProd ? pagePreloadLinks(manifest, pageSource(pageForPath(req.path))) : "",
        nonceAttr: res.locals.nonce ? ` nonce="${res.locals.nonce}"` : "",
        umamiScript,
      });

      res
        .status(rendered.status ?? 200)
        .set({ "Content-Type": "text/html" })
        .end(html);
    } catch (error) {
      try {
        if (!isProd && vite && error instanceof Error) {
          vite.ssrFixStacktrace(error);
        }
      } catch (traceError) {
        // oxlint-disable-next-line eslint/no-console -- server log: stderr is the marketing server's log channel.
        console.error("Failed to fix stacktrace:", traceError);
      }
      res.status(500).type("text/plain").end(genericServerError(error));
    }
  });

  const port = Number(process.env.PORT) || 3001; // Avoid port 3000 used by NestJS
  app.listen(port, "0.0.0.0", () => {
    // oxlint-disable-next-line eslint/no-console -- server log: the start-up line on stdout.
    console.log(`Server started at http://0.0.0.0:${port}`);
  });
}

void createServer();

import { sentryVitePlugin } from "@sentry/vite-plugin";
import type { Plugin, PluginOption } from "vite";

type Env = Record<string, string | undefined>;

/** Where the client build writes its files; the plugin uploads its maps from there. */
const CLIENT_BUILD_DIR = "build/client";

export interface SentrySourceMapSettings {
  /** Vite `build.sourcemap` for the client environment only. */
  sourcemap: boolean | "hidden";
  /** Plugins that run in the client environment only. */
  plugins: Array<Plugin>;
}

const isPlugin = (option: unknown): option is Plugin =>
  typeof option === "object" && option !== null && "name" in option;

/** Every plugin in a (possibly nested) plugin option. */
const pluginsIn = (option: unknown): Array<Plugin> =>
  Array.isArray(option) ? option.flatMap(pluginsIn) : isPlugin(option) ? [option] : [];

/** The browser build's Vite environment (React Router names the server one `ssr`). */
export const isClientEnvironment = (environment: { name: string }): boolean =>
  environment.name === "client";

/**
 * The plugins with Vite's `applyToEnvironment` set to the client environment. React Router 8 builds
 * the client and the server in one Vite build (the Environment API), so the config no longer runs
 * once per build and a plugin left unscoped would also run in the server environment.
 */
function onlyInClientBuild(option: PluginOption): Array<Plugin> {
  return pluginsIn(option).map((plugin) => ({
    ...plugin,
    applyToEnvironment: isClientEnvironment,
  }));
}

/**
 * True only when everything an upload needs is present. Local and CI builds have no token, so
 * they skip the upload silently and emit no source maps at all.
 */
export function sentryUploadConfigured(env: Env): boolean {
  return Boolean(
    env.SENTRY_AUTH_TOKEN?.trim() && env.SENTRY_ORG?.trim() && env.SENTRY_PROJECT?.trim(),
  );
}

/**
 * Browser source maps for Sentry (BE-07, audit L14), never shipped publicly:
 * - only the client environment (React Router 8 builds client and server in one Vite build; the
 *   vite config sets the maps on `environments.client` and the plugins apply to it alone, so the
 *   server bundle gets no maps and no upload), and only when `SENTRY_AUTH_TOKEN`, `SENTRY_ORG` and `SENTRY_PROJECT` are all set;
 * - maps are `hidden` (no `//# sourceMappingURL` comment in the shipped JS), uploaded by the
 *   Sentry plugin, and never written to `build/client` (`sourcemaps.delete`), so they never reach
 *   the image or the server;
 * - `server/noSourceMaps.ts` refuses any `*.map` request as a backstop.
 * Otherwise no maps are generated and no plugin runs.
 */
export function sentrySourceMaps(env: Env): SentrySourceMapSettings {
  if (!sentryUploadConfigured(env)) {
    return { sourcemap: false, plugins: [] };
  }
  const release = env.SENTRY_RELEASE?.trim();
  return {
    sourcemap: "hidden",
    plugins: onlyInClientBuild(
      sentryVitePlugin({
        authToken: env.SENTRY_AUTH_TOKEN?.trim(),
        org: env.SENTRY_ORG?.trim(),
        project: env.SENTRY_PROJECT?.trim(),
        ...(env.SENTRY_URL?.trim() && { url: env.SENTRY_URL.trim() }),
        telemetry: false,
        // A Sentry outage or a bad token must not block a deploy: warn and ship without the
        // upload. Any map left behind is still never served (`server/noSourceMaps.ts`).
        errorHandler: (error) => {
          // oxlint-disable-next-line eslint/no-console -- build output: warns that the source map upload failed.
          console.warn(`[sentry] source map upload failed: ${error.message}`);
        },
        // The release is set at runtime (`SENTRY_RELEASE` through `window.ENV`); events match the
        // uploaded maps through the debug ids the plugin injects, so no release is created here
        // unless one is named for the build.
        release: release ? { name: release, inject: false } : { inject: false, create: false },
        sourcemaps: {
          assets: [`./${CLIENT_BUILD_DIR}/**`],
          // Every map of the build is removed, uploaded or not (a failed upload included), and
          // never written to the output folder.
          delete: true,
        },
      }),
    ),
  };
}

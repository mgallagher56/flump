// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { isClientEnvironment, sentrySourceMaps, sentryUploadConfigured } from "./sentrySourceMaps";

const FULL = { SENTRY_AUTH_TOKEN: "sntrys_test", SENTRY_ORG: "flump", SENTRY_PROJECT: "web" };

const pluginNames = (plugins: Array<unknown>): Array<string> =>
  plugins.flat(Number.POSITIVE_INFINITY).map((p) => (p as { name?: string } | null)?.name ?? "");

describe("browser source maps for Sentry (BE-07, L14)", () => {
  it("skips silently, with no maps at all, without the token, org or project", () => {
    for (const env of [
      {},
      { ...FULL, SENTRY_AUTH_TOKEN: "" },
      { ...FULL, SENTRY_AUTH_TOKEN: "   " },
      { ...FULL, SENTRY_ORG: undefined },
      { ...FULL, SENTRY_PROJECT: "" },
    ]) {
      expect(sentryUploadConfigured(env)).toBe(false);
      expect(sentrySourceMaps(env)).toEqual({ sourcemap: false, plugins: [] });
    }
  });

  it("never touches the server build: every plugin applies to the client environment only", () => {
    const { plugins } = sentrySourceMaps(FULL);
    expect(plugins.length).toBeGreaterThan(0);
    for (const plugin of plugins) {
      expect(plugin.applyToEnvironment).toBe(isClientEnvironment);
    }
    expect(isClientEnvironment({ name: "client" })).toBe(true);
    expect(isClientEnvironment({ name: "ssr" })).toBe(false);
  });

  it("emits hidden maps (no sourceMappingURL in shipped JS) and adds the upload plugin", () => {
    const settings = sentrySourceMaps(FULL);
    expect(settings.sourcemap).toBe("hidden");
    expect(pluginNames(settings.plugins).some((n) => n.includes("sentry"))).toBe(true);
  });
});

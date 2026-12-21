// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { appUmamiConfig, appUmamiScript } from "./umami.server";

const ID = "b59e9c65-ae32-47f1-8400-119fcf4861c4";
const ON = { UMAMI_URL: "https://stats.flump.io", UMAMI_APP_ID: ID };

describe("appUmamiConfig", () => {
  it("is on only with a valid UMAMI_URL and UMAMI_APP_ID", () => {
    expect(appUmamiConfig(ON)).toEqual({ origin: "https://stats.flump.io", websiteId: ID });
    expect(appUmamiConfig({ UMAMI_URL: ON.UMAMI_URL })).toBeNull();
    // The marketing site's id is not read here.
    expect(appUmamiConfig({ UMAMI_URL: ON.UMAMI_URL, UMAMI_SITE_ID: ID })).toBeNull();
    expect(appUmamiConfig({ ...ON, UMAMI_URL: "http://stats.flump.io" })).toBeNull();
  });
});

describe("appUmamiScript", () => {
  it("counts only the request's own host, through the app's hook", () => {
    const attrs = new Map(appUmamiScript("https://app.flump.io/app/accounts?x=1", ON));
    expect(attrs.get("src")).toBe("https://stats.flump.io/script.js");
    expect(attrs.get("data-website-id")).toBe(ID);
    expect(attrs.get("data-domains")).toBe("app.flump.io");
    expect(attrs.get("data-before-send")).toBe("flumpUmamiBeforeSend");
    expect(attrs.get("data-do-not-track")).toBe("true");
    // Fail closed: the tracker sends no view by itself, only what the app's bundle asks for.
    expect(attrs.get("data-auto-track")).toBe("false");
  });

  it("is null when counting is off", () => {
    expect(appUmamiScript("https://app.flump.io/", {})).toBeNull();
  });

  it("is null for a host that is not a plain name", () => {
    expect(appUmamiScript("http://[::1]:3000/", ON)).toBeNull();
  });
});

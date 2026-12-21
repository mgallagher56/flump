// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { marketingUmamiConfig, marketingUmamiDomains, umamiScriptTag } from "./umami";

const ID = "b59e9c65-ae32-47f1-8400-119fcf4861c4";

describe("marketingUmamiConfig", () => {
  it("is on only with a valid UMAMI_URL and UMAMI_SITE_ID", () => {
    expect(
      marketingUmamiConfig({ UMAMI_URL: "https://stats.flump.io", UMAMI_SITE_ID: ID }),
    ).toEqual({ origin: "https://stats.flump.io", websiteId: ID });
    expect(marketingUmamiConfig({ UMAMI_URL: "https://stats.flump.io" })).toBeNull();
    expect(marketingUmamiConfig({ UMAMI_SITE_ID: ID })).toBeNull();
    // The web app's id is not read here.
    expect(
      marketingUmamiConfig({ UMAMI_URL: "https://stats.flump.io", UMAMI_APP_ID: ID }),
    ).toBeNull();
  });
});

describe("marketingUmamiDomains", () => {
  it("counts the site's host with and without www", () => {
    expect(marketingUmamiDomains()).toEqual(["flump.io", "www.flump.io"]);
    expect(marketingUmamiDomains("https://www.example.test")).toEqual([
      "example.test",
      "www.example.test",
    ]);
  });
});

describe("umamiScriptTag", () => {
  it("is empty when counting is off", () => {
    expect(umamiScriptTag(null)).toBe("");
  });

  it("writes a deferred external tag with the tracker options", () => {
    expect(umamiScriptTag({ origin: "https://stats.flump.io", websiteId: ID })).toBe(
      `<script defer src="https://stats.flump.io/script.js" data-website-id="${ID}" data-host-url="https://stats.flump.io" data-domains="flump.io,www.flump.io" data-auto-track="false" data-exclude-search="true" data-exclude-hash="true" data-do-not-track="true" data-before-send="flumpUmamiBeforeSend"></script>`,
    );
  });
});

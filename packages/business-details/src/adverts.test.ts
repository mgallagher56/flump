// @vitest-environment node
import { ADVERTS } from "@flump/product/adverts";
import { describe, expect, it } from "vite-plus/test";
import { advertChoice, advertCookie, advertNamed } from "./adverts.js";

describe("the adverts' names", () => {
  it("are lower case words with hyphens that fit the column, each listed once", () => {
    for (const name of ADVERTS) {
      expect(name).toMatch(/^[a-z0-9]+(-[a-z0-9]+)+$/);
      expect(name.length).toBeLessThanOrEqual(40);
    }
    expect(new Set(ADVERTS).size).toBe(ADVERTS.length);
  });

  it("are the only ones taken from a link", () => {
    expect(advertNamed("meta-budget-jan")).toBe("meta-budget-jan");
    expect(advertNamed("META-BUDGET-JAN")).toBeNull();
    expect(advertNamed("alex@example.invalid")).toBeNull();
    expect(advertNamed(null)).toBeNull();
  });
});

describe("advertChoice", () => {
  it.each([
    ["", null],
    ["flump_advert=meta-budget-jan", "meta-budget-jan"],
    ["a=1; flump_advert=no; b=2", "no"],
    ["flump_advert=somebody-else", null],
    ["not_flump_advert=no", null],
  ])("reads %j as %j", (cookies, choice) => {
    expect(advertChoice(cookies)).toBe(choice);
  });
});

describe("advertCookie", () => {
  it.each(["flump.io", "app.flump.io"])("covers the site and the app from %s", (hostname) => {
    expect(
      advertCookie("meta-budget-jan", 30, { hostname, protocol: "https:", site: "flump.io" }),
    ).toBe(
      // 30 days of 86,400 seconds.
      "flump_advert=meta-budget-jan; Path=/; Max-Age=2592000; SameSite=Lax; Domain=flump.io; Secure",
    );
  });

  it.each(["localhost", "notflump.io"])("stays on %s alone", (hostname) => {
    expect(advertCookie("", 0, { hostname, protocol: "http:", site: "flump.io" })).toBe(
      "flump_advert=; Path=/; Max-Age=0; SameSite=Lax",
    );
  });
});

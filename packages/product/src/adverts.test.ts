import { describe, expect, it } from "vite-plus/test";
import { ADVERT_REFUSED, ADVERTS } from "./adverts.js";

describe("the adverts' names", () => {
  it("are lower case words with hyphens that fit the column, each listed once", () => {
    for (const name of ADVERTS) {
      expect(name).toMatch(/^[a-z0-9]+(-[a-z0-9]+)+$/);
      expect(name.length).toBeLessThanOrEqual(40);
    }
    expect(new Set(ADVERTS).size).toBe(ADVERTS.length);
  });

  it("never include the word that means a person said no", () => {
    expect(ADVERTS).not.toContain(ADVERT_REFUSED);
  });
});

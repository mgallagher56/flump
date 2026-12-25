import { describe, expect, it } from "vite-plus/test";
import { LEGAL_PAGES } from "./legalPages.js";
import { LEGAL_VERSIONS } from "./legalVersions.js";

describe("LEGAL_VERSIONS", () => {
  it("is the top of every page's history, so a new version cannot be added to one alone", () => {
    expect(LEGAL_VERSIONS).toEqual(
      Object.fromEntries(
        LEGAL_PAGES.map(({ key, version, updated }) => [key, { version, updated }]),
      ),
    );
  });
});

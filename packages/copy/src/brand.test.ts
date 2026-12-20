import { describe, expect, it } from "vite-plus/test";
import { APP_NAME, SITE_TAGLINE, TAGLINE } from "./brand.js";

// Fixed wording (owner ruling, 14 November 2026): a change here needs the owner, so these are
// written out by hand rather than built from the constants.
describe("brand words", () => {
  it("keeps the owner's exact name and tagline", () => {
    expect(APP_NAME).toBe("Flump");
    expect(TAGLINE).toBe("Finance without the fog");
  });

  it("joins them with a colon and lowers the tagline's first letter", () => {
    expect(SITE_TAGLINE).toBe("Flump: finance without the fog");
  });
});

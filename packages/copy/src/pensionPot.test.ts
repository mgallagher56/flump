import { describe, expect, it } from "vite-plus/test";
import { potChangeBasis, potChangeLabel, potChangeValue } from "./pensionPot.js";

describe("the pot estimate's words", () => {
  it("says what a change comes to in the pot, both ways, with what it assumes", () => {
    expect(potChangeLabel).toBe("Your pot after 10 years");
    expect(potChangeValue(13_441)).toBe("~£13,400 more");
    expect(potChangeValue(-13_441)).toBe("~£13,400 less");
    expect(potChangeBasis).toBe(
      "The pot figure is in today's money, if investments grow 5% a year before inflation of 2% and before charges.",
    );
  });
});

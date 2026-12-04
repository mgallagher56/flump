import { describe, expect, it } from "vite-plus/test";
import { class4AnnualMaximumNote } from "./class4-annual-maximum-note.js";

describe("class4AnnualMaximumNote", () => {
  it("states the capped Class 4, the uncapped Class 4 and the Class 1 it assumes, in whole pounds", () => {
    // Case C, 2026/27: Class 4 393.67 after the maximum, 1,045.80 before, Class 1 2,194.40.
    expect(
      class4AnnualMaximumNote({
        class4AnnualMaximumApplied: true,
        seClass4NIDue: 393.67,
        class4BeforeAnnualMaximum: 1045.8,
        class1AssumedAtMainRate: 2194.4,
      }),
    ).toBe(
      "Class 4 is £394, not £1,046, because National Insurance has a yearly maximum when you also pay Class 1 on a salary. This assumes £2,194 of Class 1 at the main rate on the salary above, from one job.",
    );
  });

  it("is null when the maximum did not lower Class 4", () => {
    expect(
      class4AnnualMaximumNote({
        class4AnnualMaximumApplied: false,
        seClass4NIDue: 385.8,
        class4BeforeAnnualMaximum: 385.8,
        class1AssumedAtMainRate: 1394.4,
      }),
    ).toBeNull();
  });
});

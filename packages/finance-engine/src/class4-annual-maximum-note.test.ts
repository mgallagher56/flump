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
      "Class 4 is £394, not £1,046, because National Insurance has a yearly maximum when you also pay Class 1 on a salary. This assumes £2,194 of Class 1 at the main rate on your salary, from one job.",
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

  it("is null when the lowered and the full Class 4 read the same in whole pounds", () => {
    // Case (a), salary 40,000 and profit 13,700: Class 4 67.67 after the maximum, 67.80 before.
    // Both read £68, which main's Tax page wrote as "Class 4 is £68, not £68".
    expect(
      class4AnnualMaximumNote({
        class4AnnualMaximumApplied: true,
        seClass4NIDue: 67.67,
        class4BeforeAnnualMaximum: 67.8,
        class1AssumedAtMainRate: 2194.4,
      }),
    ).toBeNull();
  });

  it("shows the note when the two amounts are one pound apart as displayed", () => {
    // Salary 40,000 and profit 13,720: Class 4 68.07 after the maximum (£68), 69.00 before (£69).
    expect(
      class4AnnualMaximumNote({
        class4AnnualMaximumApplied: true,
        seClass4NIDue: 68.07,
        class4BeforeAnnualMaximum: 69,
        class1AssumedAtMainRate: 2194.4,
      }),
    ).toBe(
      "Class 4 is £68, not £69, because National Insurance has a yearly maximum when you also pay Class 1 on a salary. This assumes £2,194 of Class 1 at the main rate on your salary, from one job.",
    );
  });

  it("writes every amount in pence when asked, and compares at that precision", () => {
    // Case (b), salary 40,845 and profit 12,590: Class 4 0.40 after the maximum, 1.20 before,
    // Class 1 2,262.00. In whole pounds this read "£0, not £1"; in pence it agrees with the sum.
    expect(
      class4AnnualMaximumNote(
        {
          class4AnnualMaximumApplied: true,
          seClass4NIDue: 0.4,
          class4BeforeAnnualMaximum: 1.2,
          class1AssumedAtMainRate: 2262,
        },
        { showPence: true },
      ),
    ).toBe(
      "Class 4 is £0.40, not £1.20, because National Insurance has a yearly maximum when you also pay Class 1 on a salary. This assumes £2,262.00 of Class 1 at the main rate on your salary, from one job.",
    );
    // 67.67 against 67.80 differs in pence, so the note shows there.
    expect(
      class4AnnualMaximumNote(
        {
          class4AnnualMaximumApplied: true,
          seClass4NIDue: 67.67,
          class4BeforeAnnualMaximum: 67.8,
          class1AssumedAtMainRate: 2194.4,
        },
        { showPence: true },
      ),
    ).toBe(
      "Class 4 is £67.67, not £67.80, because National Insurance has a yearly maximum when you also pay Class 1 on a salary. This assumes £2,194.40 of Class 1 at the main rate on your salary, from one job.",
    );
  });
});

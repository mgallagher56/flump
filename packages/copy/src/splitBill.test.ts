import { splitBillTool } from "@flump/finance-engine/calculators";
import { describe, expect, it } from "vite-plus/test";
import { splitBillAnnouncement, splitBillCaption } from "./splitBill.js";

const caption = (bill: number, tipPercent: number, people: number) =>
  splitBillCaption(splitBillTool({ bill, tipPercent, people }));

describe("the Split a bill words", () => {
  it("says what it comes to, with and without a tip", () => {
    expect(caption(80, 10, 4)).toBe("£88.00 between 4 people, with a tip of £8.00.");
    expect(caption(80, 0, 4)).toBe("£80.00 between 4 people, with no tip.");
  });

  it("says who pays the odd pennies", () => {
    expect(caption(100, 0, 3)).toBe(
      "£100.00 between 3 people, with no tip. 1 person pays £0.01 more, so it adds up.",
    );
    expect(caption(50, 0, 3)).toBe(
      "£50.00 between 3 people, with no tip. 2 people pay £0.01 more, so it adds up.",
    );
  });

  it("reads the whole result out", () => {
    expect(splitBillAnnouncement(splitBillTool({ bill: 1250, tipPercent: 0, people: 2 }))).toBe(
      "Each person pays £625.00. £1,250.00 between 2 people, with no tip.",
    );
  });
});

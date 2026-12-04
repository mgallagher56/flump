import { describe, expect, it } from "vite-plus/test";
import {
  breathingRoomPhrase,
  breathingRoomValue,
  breathingRoomShownMonths,
  describeBreathingRoom,
  formatBreathingRoomFigure,
} from "./breathing-room-wording.js";

describe("breathingRoomValue (owner rulings 15 and 18 November 2026; round down, 27 November 2026; halves, 4 December 2026)", () => {
  it.each([
    // Under a year: the nearest half month, halves up (owner, 4 December 2026), the plural
    // following the figure as shown.
    [0, "About 0 months"],
    // Above 0 but under a quarter: never "About 0 months".
    [0.1, "Less than 0.5 months"],
    [0.2, "Less than 0.5 months"],
    // 0.24 is 0.2 to one decimal place: still under a quarter.
    [0.24, "Less than 0.5 months"],
    // 0.25 is 0.3 to one decimal place, nearest half 0.5.
    [0.25, "About 0.5 months"],
    [0.5, "About 0.5 months"],
    // 0.7 is nearer 0.5 than 1; 0.8 is nearer 1.
    [0.7, "About 0.5 months"],
    [0.8, "About 1 month"],
    [1, "About 1 month"],
    // 1.04 is 1.0 to one decimal place, nearest half 1: "1 month".
    [1.04, "About 1 month"],
    // 1.2 is nearer 1 than 1.5: "1 month", not "1 months".
    [1.2, "About 1 month"],
    // The owner's examples: 4.3 to 4.5, 4.47 (4.5) to 4.5, 4.8 to 5.
    [4.3, "About 4.5 months"],
    [4.47, "About 4.5 months"],
    [4.8, "About 5 months"],
    // 4.2 is nearer 4; 4.24 is 4.2 to one decimal place, so 4 too; 4.25 is 4.3, so 4.5.
    [4.2, "About 4 months"],
    [4.24, "About 4 months"],
    [4.25, "About 4.5 months"],
    // 4.7 is nearer 4.5; 4.75 is 4.8, so 5.
    [4.7, "About 4.5 months"],
    [4.75, "About 5 months"],
    [11.4, "About 11.5 months"],
    // 11.7 is nearer 11.5 than 12: still under a year.
    [11.7, "About 11.5 months"],
    // 11.75 to 11.96 round to 12, so a year, never "About 12 months".
    [11.75, "About 1 year"],
    [11.94, "About 1 year"],
    [11.95, "About 1 year"],
    [11.96, "About 1 year"],
    [12, "About 1 year"],
    [12.04, "About 1 year"],
    // From a year, whole months round down from the one-decimal figure (fable-decider and owner,
    // 27 November 2026): 12.5 is 12 months = 1 year (was 1 year 1 month, half up).
    [12.4, "About 1 year"],
    [12.5, "About 1 year"],
    // 12.96 is 13.0 at one decimal place: 13 months = 1 year 1 month.
    [12.96, "About 1 year 1 month"],
    [13, "About 1 year 1 month"],
    // The device check's 21,000 / 1,275 = 16.47, stored as 16.5: 16 months = 1 year 4 months.
    [16.47, "About 1 year 4 months"],
    [16.5, "About 1 year 4 months"],
    // 23.6 and 23.94 (23.9) are 23 months = 1 year 11 months (23.6 was 2 years, half up).
    [23.6, "About 1 year 11 months"],
    [23.94, "About 1 year 11 months"],
    // 23.99 is 24.0 at one decimal place: 24 months = 2 years, with no "0 months".
    [23.99, "About 2 years"],
    [24, "About 2 years"],
    // 27 months = 2 years 3 months.
    [27, "About 2 years 3 months"],
    // 120 months = 10 years, the last figure before the cap.
    [120, "About 10 years"],
    // Above the cap: floor(121 / 12) = 10.
    [121, "More than 10 years"],
  ])("%s months reads %s", (months, expected) => {
    expect(breathingRoomValue(months)).toBe(expected);
  });

  it("says Not set for an unknown figure, never 0", () => {
    expect(breathingRoomValue(null)).toBe("Not set");
    expect(breathingRoomValue(undefined)).toBe("Not set");
    expect(breathingRoomValue(Number.NaN)).toBe("Not set");
    expect(describeBreathingRoom(null)).toBeNull();
  });

  it("treats a negative figure as 0 months", () => {
    expect(breathingRoomValue(-2)).toBe("About 0 months");
  });
});

describe("the other forms", () => {
  it("splits the lead-in from the figure for a result block", () => {
    expect(describeBreathingRoom(13)).toEqual({ leadIn: "About", figure: "1 year 1 month" });
    expect(describeBreathingRoom(150)).toEqual({ leadIn: "More than", figure: "12 years" });
    expect(describeBreathingRoom(0.1)).toEqual({ leadIn: "Less than", figure: "0.5 months" });
  });

  it("gives the figure alone, with the cap as N+ years", () => {
    // 4.7 is nearer 4.5 than 5.
    expect(formatBreathingRoomFigure(4.7)).toBe("4.5 months");
    expect(formatBreathingRoomFigure(0.2)).toBe("under 0.5 months");
    expect(formatBreathingRoomFigure(13)).toBe("1 year 1 month");
    expect(formatBreathingRoomFigure(150)).toBe("12+ years");
    expect(formatBreathingRoomFigure(null)).toBe("Not set");
  });

  it("lower-cases the lead-in inside a sentence", () => {
    expect(breathingRoomPhrase(1.5)).toBe("about 1.5 months");
    expect(breathingRoomPhrase(24)).toBe("about 2 years");
    expect(breathingRoomPhrase(130)).toBe("more than 10 years");
    expect(breathingRoomPhrase(0.2)).toBe("less than 0.5 months");
  });
});

describe("breathingRoomShownMonths", () => {
  it.each([
    // 4.3 to 4.5, 4.8 to 5, 4.47 (4.5) to 4.5, 4.24 (4.2) to 4, 4.25 (4.3) to 4.5, below 0 to 0.
    [4.3, 4.5],
    [4.8, 5],
    [4.47, 4.5],
    [4.24, 4],
    [4.25, 4.5],
    [-1, 0],
    // 11.7 is still under a year; 11.75 reads "1 year" (12); 14.6 reads "1 year 2 months" (14).
    [11.7, 11.5],
    [11.75, 12],
    [14.6, 14],
  ])("shows %s as %s", (months, shown) => {
    expect(breathingRoomShownMonths(months)).toBe(shown);
  });
});

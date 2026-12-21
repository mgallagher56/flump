import { describe, expect, it } from "vite-plus/test";
import { addWorkLogHours, formatWorkTimerElapsed, workTimerHours } from "./index.js";

const START = Date.UTC(2026, 11, 21, 9, 0, 0);
const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;

describe("workTimerHours", () => {
  it("counts whole hours exactly", () => {
    // 2 h 0 m = 7,200 s = 200 hundredths of an hour (36 s each) = 2.00 h
    expect(workTimerHours(START, START + 2 * HOUR)).toBe(2);
  });

  it("rounds to the nearest hundredth of an hour, half up", () => {
    // 1 h 15 m = 4,500 s = 125 hundredths exactly = 1.25 h
    expect(workTimerHours(START, START + HOUR + 15 * MINUTE)).toBe(1.25);
    // 17 s is under half a hundredth (18 s): 0 hundredths, raised to the 0.01 floor
    expect(workTimerHours(START, START + 17 * SECOND)).toBe(0.01);
    // 54 s = 1.5 hundredths: half up to 2 = 0.02 h
    expect(workTimerHours(START, START + 54 * SECOND)).toBe(0.02);
    // 53.999 s is just under 1.5 hundredths: 1 = 0.01 h
    expect(workTimerHours(START, START + 53_999)).toBe(0.01);
    // 20 m = 1,200 s = 33.33 hundredths: 33 = 0.33 h
    expect(workTimerHours(START, START + 20 * MINUTE)).toBe(0.33);
    // 40 m = 2,400 s = 66.67 hundredths: 67 = 0.67 h
    expect(workTimerHours(START, START + 40 * MINUTE)).toBe(0.67);
  });

  it("saves at least 0.01 h, even for a stop at the start time", () => {
    expect(workTimerHours(START, START)).toBe(0.01);
  });

  it("refuses a stop before the start", () => {
    expect(() => workTimerHours(START, START - 1)).toThrow(RangeError);
  });
});

describe("addWorkLogHours", () => {
  it("adds in whole hundredths, so no float error shows", () => {
    // 0.1 + 0.2 is 0.30000000000000004 in floats; 10 + 20 hundredths = 0.30
    expect(addWorkLogHours(0.1, 0.2)).toBe(0.3);
    // 1.25 + 0.33 = 125 + 33 hundredths = 1.58
    expect(addWorkLogHours(1.25, 0.33)).toBe(1.58);
  });
});

describe("formatWorkTimerElapsed", () => {
  it("shows hours, minutes and seconds", () => {
    expect(formatWorkTimerElapsed(START, START)).toBe("0:00:00");
    // 1 h 5 m 9 s
    expect(formatWorkTimerElapsed(START, START + HOUR + 5 * MINUTE + 9 * SECOND)).toBe("1:05:09");
    // 12 h 0 m 59.999 s: part seconds drop
    expect(formatWorkTimerElapsed(START, START + 12 * HOUR + 59_999)).toBe("12:00:59");
  });

  it("shows 0:00:00 when the device clock is behind the start", () => {
    expect(formatWorkTimerElapsed(START, START - 5 * SECOND)).toBe("0:00:00");
  });
});

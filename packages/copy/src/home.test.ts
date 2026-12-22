import { describe, expect, it } from "vite-plus/test";
import {
  barLine,
  changeLine,
  CHECKLIST,
  leftOutSentence,
  missedLine,
  ratesNoticeSentence,
  readoutLine,
  sinceLabel,
  spokenPounds,
  todayLine,
  trendIntro,
} from "./home.js";

describe("Home words", () => {
  it("names the month since, with the year only when it is not this year's", () => {
    expect(sinceLabel("2026-10", "2026-11")).toBe("October");
    expect(sinceLabel("2025-12", "2026-01")).toBe("December 2025");
  });

  it("a change has no sign: the arrow and the spoken word carry the direction", () => {
    expect(changeLine({ priorMonth: "2026-10", change: 320 }, "2026-11")).toEqual({
      direction: "up",
      text: "£320 since October",
      spoken: "up £320 since October",
    });
    expect(changeLine({ priorMonth: "2025-12", change: -1250 }, "2026-01")).toEqual({
      direction: "down",
      text: "£1,250 since December 2025",
      spoken: "down £1,250 since December 2025",
    });
    expect(changeLine({ priorMonth: "2026-10", change: 0 }, "2026-11")).toEqual({
      direction: "flat",
      text: "Same as October",
      spoken: "same as October",
    });
  });

  it("speaks a minus as minus", () => {
    expect(spokenPounds(-6400)).toBe("minus £6,400");
    expect(spokenPounds(52_100)).toBe("£52,100");
  });

  it("leaves nothing to say when nothing is left out", () => {
    expect(leftOutSentence([])).toBe("");
    expect(leftOutSentence(["studentLoan"])).toBe("Not counting your student loan.");
  });
});

const bar = {
  month: "2026-10",
  netWorth: -6400,
  latest: false,
  missedBefore: null,
  top: 0,
  height: 100,
  fittedHeight: 100,
  isToday: false,
};

describe("the trend bars", () => {
  it("introduces one check-in or several", () => {
    expect(trendIntro(1)).toBe("Net worth at your latest monthly check-in.");
    expect(trendIntro(7)).toBe("Net worth at your last 7 monthly check-ins, oldest first.");
  });

  it("says each bar, today and any missed months", () => {
    expect(barLine(bar)).toBe("October 2026: minus £6,400");
    expect(barLine({ ...bar, netWorth: 52_100, latest: true })).toBe(
      "October 2026, the latest: £52,100",
    );
    expect(readoutLine({ ...bar, netWorth: 635_755 })).toBe("October 2026: £635,755");
    expect(readoutLine(bar, true)).toBe("October 2026: £••••");
    expect(readoutLine({ ...bar, netWorth: 641_700, isToday: true })).toBe("Today: £641,700");
    expect(todayLine(-6400)).toBe("Today: minus £6,400");
    expect(missedLine({ from: "2026-07", to: "2026-07", count: 1 })).toBe(
      "No check-in for July 2026",
    );
    expect(missedLine({ from: "2026-06", to: "2026-08", count: 3 })).toBe(
      "No check-ins from June 2026 to August 2026",
    );
  });
});

describe("the rates notice", () => {
  const year = { calendarYear: "2027/28", ratesYear: "2027/28", isFallback: false };

  it("is empty for the calendar year's confirmed rates, and says which year's otherwise", () => {
    expect(ratesNoticeSentence(year)).toBe("");
    expect(ratesNoticeSentence({ ...year, kind: "provisional" })).toBe(
      "2027/28 rates are provisional: announced but not yet confirmed. Figures may change.",
    );
    expect(ratesNoticeSentence({ ...year, ratesYear: "2026/27", isFallback: true })).toBe(
      "Using 2026/27 rates. The 2027/28 rates are not in Flump yet, so figures may be out of date.",
    );
    expect(ratesNoticeSentence({ ...year, ratesYear: "2026/27" })).toBe(
      "Using 2026/27 rates, not 2027/28 rates, so figures may be out of date.",
    );
  });
});

describe("the setup checklist", () => {
  it("names the next step, the skip and the progress", () => {
    expect(CHECKLIST.next("Budget")).toBe("Next: Budget");
    expect(CHECKLIST.notForMeLabel("Budget")).toBe("Not for me, skip Budget");
    expect(CHECKLIST.ringValue(2, 5)).toBe("2 of 5");
  });
});

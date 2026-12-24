import { describe, expect, it } from "vite-plus/test";
import { typePhraseLabel } from "./accountData.js";
import {
  REVIEW,
  REVIEW_LINES,
  SAVE_ERRORS,
  SETUP_QUESTION,
  SETUP_TOTAL,
  STEPPER,
} from "./onboarding.js";
import { checkInDayLabel } from "./settings.js";

describe("setup, deletion and settings sentences", () => {
  it("fills in each sentence", () => {
    expect(STEPPER.stepOf(2, 4)).toBe("Step 2 of 4");
    expect(REVIEW.editGroup("Housing")).toBe("Edit Housing");
    expect(REVIEW.missingLine("Your income")).toBe("Your income to finish setting up.");
    expect(REVIEW.aMonth("£900")).toBe("£900 a month");
    expect(typePhraseLabel("DELETE")).toBe("Type DELETE to confirm");
    expect(checkInDayLabel(1)).toBe("1st");
    expect(checkInDayLabel(22)).toBe("22nd");
  });
});

describe("set-up's question", () => {
  it("names the pages everyone has, and says nothing while none is open", () => {
    expect(SETUP_QUESTION.always([])).toBe("");
    expect(SETUP_QUESTION.always(["Budget"])).toBe("You always have the Budget page too.");
    expect(SETUP_QUESTION.always(["Income", "Budget", "Savings"])).toBe(
      "You always have the Income, Budget and Savings pages too.",
    );
  });

  it("names the area someone can go straight to", () => {
    expect(SETUP_QUESTION.goStraightTo("Group expenses")).toBe("Go straight to Group expenses");
  });
});

describe("the phone's set-up form", () => {
  it("says what a month comes to when more goes out than comes in", () => {
    expect(SETUP_TOTAL.shortLine("£2,000", "£2,300")).toBe("£2,000 comes in and £2,300 goes out.");
  });

  it("says the mortgage is off the home only where there is one", () => {
    expect(SETUP_TOTAL.homeCounted("£100,000", true)).toBe(
      "Includes £100,000 for your home, after its mortgage.",
    );
    expect(SETUP_TOTAL.homeCounted("£300,000", false)).toBe("Includes £300,000 for your home.");
  });

  it("writes each answer in a few words on the review", () => {
    expect([
      REVIEW_LINES.salary("£36,000"),
      REVIEW_LINES.takeHome("£2,400"),
      REVIEW_LINES.age(31),
      REVIEW_LINES.studentLoan("Plan 2"),
      REVIEW_LINES.homeWorth("£300,000"),
      REVIEW_LINES.mortgageLeft("£200,000"),
      REVIEW_LINES.payment("£900"),
      REVIEW_LINES.other("£600"),
      REVIEW_LINES.saved("£5,000"),
      REVIEW_LINES.pot("£15,000"),
      REVIEW_LINES.contribution("5%"),
      REVIEW_LINES.owed("£2,000"),
    ]).toEqual([
      "£36,000 a year",
      "£2,400 a month",
      "age 31",
      "student loan: Plan 2",
      "home worth £300,000",
      "£200,000 left on the mortgage",
      "£900 a month",
      "£600 other spending",
      "£5,000 saved",
      "£15,000 in pensions",
      "5% pension contribution",
      "£2,000 owed",
    ]);
  });
});

describe("web-only setup words", () => {
  it("writes out what web says when a save fails or cannot be confirmed", () => {
    expect(SAVE_ERRORS.webFinish).toBe(
      "We could not save your details. They are still in this browser tab. Check your connection and try again.",
    );
    expect(SAVE_ERRORS.webSaveAndExit).toBe(
      "We could not save your details. They are still in this browser tab. Check your connection and try again.",
    );
    expect(REVIEW.savedNotes.webUnconfirmed).toBe(
      'We could not confirm your details were saved. They are still in this browser tab. Select "Finish and open Home" again.',
    );
  });
});

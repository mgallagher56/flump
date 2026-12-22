import { describe, expect, it } from "vite-plus/test";
import { typePhraseLabel } from "./accountData.js";
import { REVIEW, SAVE_ERRORS, STEPPER } from "./onboarding.js";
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

describe("web-only setup words", () => {
  it("writes out what web says when a save fails or cannot be confirmed", () => {
    expect(SAVE_ERRORS.webFinish).toBe(
      "We could not save your details. They are still in this browser tab. Check your connection and try again.",
    );
    expect(SAVE_ERRORS.webSaveAndExit).toBe(
      "We could not save your details. They are still in this browser tab. Check your connection and try again.",
    );
    expect(REVIEW.savedNotes.webUnconfirmed).toBe(
      'We could not confirm your details were saved. They are still in this browser tab. Select "Finish and open dashboard" again.',
    );
  });
});

import type { TermsStatusResponse } from "@flump/api-contract";
import { describe, expect, it } from "vite-plus/test";
import {
  TERMS_BUTTON,
  TERMS_WAY_OUT,
  TERMS_WAY_OUT_SECTION,
  termsAsk,
  termsHeading,
  termsLines,
  termsStart,
} from "./terms.js";

const page = (version: string, changed = false) => ({
  version,
  updated: "25 November 2026",
  effectiveFrom: "2026-11-25",
  path: "/terms",
  changed,
});
const status = (over: Partial<TermsStatusResponse>): TermsStatusResponse => ({
  required: true,
  agreed: false,
  firstTime: false,
  terms: page("0.1"),
  privacyNotice: page("0.2"),
  ...over,
});

describe("agreeing the terms", () => {
  it("asks for agreement on a first visit or a terms change, and only reading for a privacy change", () => {
    expect(termsAsk(status({ firstTime: true }))).toBe("agree");
    expect(termsAsk(status({ terms: page("0.2", true) }))).toBe("agree");
    expect(termsAsk(status({ privacyNotice: page("0.3", true) }))).toBe("read-privacy");
  });

  it("picks the heading for each case", () => {
    expect(termsHeading(status({ firstTime: true }))).toBe("Please read and agree to our terms");
    expect(termsHeading(status({ terms: page("0.2", true) }))).toBe("Our terms have changed");
    expect(termsHeading(status({ privacyNotice: page("0.3", true) }))).toBe(
      "Our privacy notice has changed",
    );
    expect(
      termsHeading(status({ terms: page("0.2", true), privacyNotice: page("0.3", true) })),
    ).toBe("Our terms and privacy notice have changed");
  });

  it("asks for agreement to the terms, and only to read the privacy notice", () => {
    expect(termsLines(status({ firstTime: true }))).toEqual({
      terms:
        "Read our terms of use (version 0.1, 25 November 2026). They are the agreement between you and Flump.",
      privacy:
        "Please also read our privacy notice (version 0.2). It explains what we hold about you and why. You do not need to agree to it.",
      button: "By selecting Agree and continue, you agree to the terms of use.",
    });
  });

  it("on a privacy notice change alone, asks for no agreement and names the terms agreed before", () => {
    const lines = termsLines(status({ privacyNotice: page("0.3", true) }));
    expect(lines.terms).toBeNull();
    expect(lines.button).toBe(
      "By selecting Continue, you carry on under the terms of use you agreed to before (version 0.1).",
    );
    expect(lines.privacy).toMatch(/^Read our privacy notice \(version 0\.3\)\./);
  });

  it("says when the terms start only to someone who agreed before and is asked early", () => {
    const terms = { ...page("0.8", true), effectiveFrom: "2027-01-12" };
    expect(termsStart(status({ terms }), "2027-01-11")).toBe("They apply from 12 January 2027.");
    // A new person's terms apply from when they create an account.
    expect(termsStart(status({ firstTime: true, terms }), "2026-12-25")).toBeNull();
    expect(termsStart(status({ terms }), "2027-01-12")).toBeNull();
    // Only the privacy notice is new: nothing is agreed, so there is no start to state.
    expect(
      termsStart(
        status({ terms: { ...terms, changed: false }, privacyNotice: page("0.3", true) }),
        "2027-01-11",
      ),
    ).toBeNull();
  });

  it("the sentence above the button names the button's own words", () => {
    for (const [ask, over] of [
      ["agree", { firstTime: true }],
      ["read-privacy", { privacyNotice: page("0.3", true) }],
    ] as const) {
      expect(termsLines(status(over)).button).toContain(`By selecting ${TERMS_BUTTON[ask]},`);
      expect(TERMS_WAY_OUT[ask]).toContain("delete your account");
      // The phone's heading and line say what web's sentences say.
      const { heading, body } = TERMS_WAY_OUT_SECTION[ask];
      expect(`${heading}, ${body}`.toLowerCase()).toBe(TERMS_WAY_OUT[ask].toLowerCase());
    }
  });
});

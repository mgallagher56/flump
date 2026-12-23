// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { APP_EVENT_NAMES, isFixedAppEvent, isIdSegment, maskPath } from "./appEvents";

/**
 * As untyped code could call it: a method's parameter is checked both ways, so this takes any
 * object, past the event types, as a caller without them would.
 */
interface LooseCheck {
  check(event: object): boolean;
}
const loose: LooseCheck["check"] = ({ check: isFixedAppEvent } satisfies LooseCheck).check;

const UUID = "3f2b8c1e-9a4d-4e6f-8b2a-1c3d5e7f9a0b";

describe("isIdSegment", () => {
  it.each([
    [UUID, true],
    [UUID.toUpperCase(), true],
    ["42", true],
    ["0", true],
    // 25 characters of base64url with a digit: a token.
    ["aB3dE5gH7jK9mN1pQ3sT5vX7z", true],
    // 25 characters, both cases, no digit.
    ["abcdefghijklmnopqrstuvwxY", true],
    // 24 characters is not long enough.
    ["aB3dE5gH7jK9mN1pQ3sT5vX7", false],
    // The app's own long words, all lower case with no digit.
    ["understanding-mortgages-and-more", false],
    ["self-assessment", false],
    ["accounts", false],
    // Words that start with a number, and a long name in capitals with no digit.
    ["30-days", false],
    ["UNDERSTANDING-MORTGAGES-AND-MORE", false],
    ["v2", false],
    ["", false],
  ])("%s is an id: %s", (segment, expected) => {
    expect(isIdSegment(segment)).toBe(expected);
  });
});

describe("maskPath", () => {
  it("replaces each id segment with :id and keeps the rest", () => {
    expect(maskPath(`/app/accounts/${UUID}`)).toBe("/app/accounts/:id");
    expect(maskPath("/app/imports/17/review")).toBe("/app/imports/:id/review");
    expect(maskPath("/household/join/aB3dE5gH7jK9mN1pQ3sT5vX7zQ")).toBe("/household/join/:id");
    expect(maskPath("/learn/understanding-mortgages")).toBe("/learn/understanding-mortgages");
    expect(maskPath("/")).toBe("/");
  });

  it("judges an escaped segment by its decoded text", () => {
    expect(maskPath("/x/%34%32")).toBe("/x/:id");
  });
});

describe("isFixedAppEvent", () => {
  it("allows each fixed event with its fixed data", () => {
    expect(isFixedAppEvent({ name: "setup-step", data: { step: "housing" } })).toBe(true);
    expect(isFixedAppEvent({ name: "setup-done" })).toBe(true);
    expect(isFixedAppEvent({ name: "check-in-done" })).toBe(true);
    expect(isFixedAppEvent({ name: "ask-open" })).toBe(true);
    expect(isFixedAppEvent({ name: "connect-ai-open" })).toBe(true);
    expect(isFixedAppEvent({ name: "learn-open", data: { guide: "understanding-debt" } })).toBe(
      true,
    );
  });

  it("refuses data outside the fixed lists and names outside the list", () => {
    expect(loose({ name: "setup-step", data: { step: "salary" } })).toBe(false);
    expect(loose({ name: "learn-open", data: { guide: "My notes" } })).toBe(false);
    expect(loose({ name: "learn-open", data: { guide: "not-a-guide" } })).toBe(false);
    expect(loose({ name: "ask-open", data: { q: "x" } })).toBe(false);
    expect(loose({ name: "balance" })).toBe(false);
  });

  it("lists the six event names", () => {
    expect([...APP_EVENT_NAMES].sort()).toEqual([
      "ask-open",
      "check-in-done",
      "connect-ai-open",
      "learn-open",
      "setup-done",
      "setup-step",
    ]);
  });
});

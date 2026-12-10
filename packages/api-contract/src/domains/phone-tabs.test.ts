import { describe, expect, it } from "vite-plus/test";
import {
  DEFAULT_PHONE_TABS,
  isPhoneTabKey,
  PHONE_TAB_KEYS,
  resolvePhoneTabs,
} from "./phone-tabs.js";
import type { PhoneTabKey } from "./phone-tabs.js";

const all = () => true;
const except =
  (...off: Array<PhoneTabKey>) =>
  (key: PhoneTabKey) =>
    !off.includes(key);

describe("phone tab keys", () => {
  it("are the ten agreed pages (Work log added 10 Dec 2026), with accounts, budget and take-home as the default", () => {
    expect([...PHONE_TAB_KEYS]).toEqual([
      "accounts",
      "budget",
      "takeHome",
      "tax",
      "savings",
      "pension",
      "retirement",
      "debt",
      "mortgage",
      "invoicing",
    ]);
    expect(DEFAULT_PHONE_TABS).toEqual(["accounts", "budget", "takeHome"]);
  });

  it("isPhoneTabKey accepts listed keys only", () => {
    expect(isPhoneTabKey("takeHome")).toBe(true);
    expect(isPhoneTabKey("home")).toBe(false);
    expect(isPhoneTabKey("more")).toBe(false);
    expect(isPhoneTabKey(3)).toBe(false);
  });
});

describe("resolvePhoneTabs", () => {
  it("shows the default three when nothing is saved", () => {
    expect(resolvePhoneTabs(null, all)).toEqual(["accounts", "budget", "takeHome"]);
    expect(resolvePhoneTabs(undefined, all)).toEqual(["accounts", "budget", "takeHome"]);
  });

  it("shows a saved pick in the order saved", () => {
    expect(resolvePhoneTabs(["mortgage", "tax", "accounts"], all)).toEqual([
      "mortgage",
      "tax",
      "accounts",
    ]);
  });

  it("skips a switched-off pick and fills from the defaults not already shown", () => {
    // tax is off: keep mortgage and accounts, then the first default not shown is budget.
    expect(resolvePhoneTabs(["mortgage", "tax", "accounts"], except("tax"))).toEqual([
      "mortgage",
      "accounts",
      "budget",
    ]);
  });

  it("fills from the full list in order once the defaults are used up or off", () => {
    // Pick savings, tax (off), pension. Defaults: accounts and budget are off, takeHome is on.
    // So savings, pension, takeHome.
    expect(
      resolvePhoneTabs(["savings", "tax", "pension"], except("tax", "accounts", "budget")),
    ).toEqual(["savings", "pension", "takeHome"]);
    // Defaults all off and nothing saved: the first on keys in list order are tax, savings, pension.
    expect(resolvePhoneTabs(null, except("accounts", "budget", "takeHome"))).toEqual([
      "tax",
      "savings",
      "pension",
    ]);
  });

  it("never repeats a key, and drops unknown keys", () => {
    expect(resolvePhoneTabs(["tax", "tax", "home"], all)).toEqual(["tax", "accounts", "budget"]);
  });

  it("uses only the first three saved keys", () => {
    expect(resolvePhoneTabs(["debt", "tax", "savings", "pension"], all)).toEqual([
      "debt",
      "tax",
      "savings",
    ]);
  });

  it("always returns three, falling back to the defaults when too few pages are on", () => {
    // Only debt is on: debt first, then the defaults fill the two holes.
    expect(resolvePhoneTabs(["debt", "tax", "savings"], (key) => key === "debt")).toEqual([
      "debt",
      "accounts",
      "budget",
    ]);
    expect(resolvePhoneTabs(null, () => false)).toEqual(["accounts", "budget", "takeHome"]);
  });
});

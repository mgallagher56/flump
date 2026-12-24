// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import {
  DEFAULT_HOME_SECTIONS,
  HOME_SECTION_KEYS,
  HOME_SECTION_ORDER,
  isDefaultSectionOrder,
  isHomeSectionKey,
  moveListedSection,
  orderSections,
  resolveSectionOrder,
  toggleHomeSection,
} from "./home-sections.js";

describe("Home's sections", () => {
  it("has every page with a card, Accounts and Retirement left out", () => {
    expect(new Set(HOME_SECTION_KEYS)).toEqual(new Set(HOME_SECTION_ORDER));
    expect(isHomeSectionKey("accounts")).toBe(false);
    expect(isHomeSectionKey("retirement")).toBe(false);
    expect(DEFAULT_HOME_SECTIONS.every((key) => HOME_SECTION_KEYS.includes(key))).toBe(true);
  });

  it("orders the sections given, by the default order unless one is given", () => {
    expect(orderSections(["budget", "debt", "savings", "pension", "mortgage"])).toEqual([
      "debt",
      "mortgage",
      "savings",
      "pension",
      "budget",
    ]);
    const order = resolveSectionOrder(["budget", "tax"]);
    expect(orderSections(["debt", "tax", "budget"], order)).toEqual(["budget", "tax", "debt"]);
  });
});

describe("resolveSectionOrder", () => {
  it("is the default order when nothing is saved", () => {
    for (const saved of [null, undefined, []]) {
      expect(resolveSectionOrder(saved)).toEqual([...HOME_SECTION_ORDER]);
    }
  });

  it("keeps the saved order and puts sections it does not name at the end, in default order", () => {
    expect(resolveSectionOrder(["budget", "pension"])).toEqual([
      "budget",
      "pension",
      "debt",
      "mortgage",
      "savings",
      "tax",
    ]);
  });

  it("drops unknown, retired and repeated keys, and a saved accounts", () => {
    expect(
      resolveSectionOrder(["forecast", "accounts", "tax", "retirement", "tax", "debt"]),
    ).toEqual(["tax", "debt", "mortgage", "savings", "pension", "budget"]);
  });
});

describe("moveListedSection", () => {
  const order = [...HOME_SECTION_ORDER];

  it("moves a section one place up or down without changing the order it was given", () => {
    expect(moveListedSection(order, order, "mortgage", -1).slice(0, 3)).toEqual([
      "mortgage",
      "debt",
      "savings",
    ]);
    expect(moveListedSection(order, order, "mortgage", 1).slice(0, 3)).toEqual([
      "debt",
      "savings",
      "mortgage",
    ]);
    expect(order).toEqual([...HOME_SECTION_ORDER]);
  });

  it("swaps with the neighbour listed, past one that is not", () => {
    expect(moveListedSection(order, ["debt", "savings"], "savings", -1).slice(0, 3)).toEqual([
      "savings",
      "mortgage",
      "debt",
    ]);
  });

  it("leaves the order alone at either end and for a section not listed", () => {
    expect(moveListedSection(order, order, "debt", -1)).toEqual(order);
    expect(moveListedSection(order, order, "budget", 1)).toEqual(order);
    expect(moveListedSection(order, ["debt"], "tax", 1)).toEqual(order);
  });

  it("can tell the default order", () => {
    expect(isDefaultSectionOrder(order)).toBe(true);
    expect(isDefaultSectionOrder(moveListedSection(order, order, "tax", -1))).toBe(false);
  });
});

describe("toggleHomeSection", () => {
  it("adds or removes one section and keeps the rest in one order", () => {
    expect(toggleHomeSection(["savings", "budget"], "debt")).toEqual(
      HOME_SECTION_KEYS.filter((key) => ["savings", "budget", "debt"].includes(key)),
    );
    expect(toggleHomeSection(["savings", "budget"], "savings")).toEqual(["budget"]);
  });
});

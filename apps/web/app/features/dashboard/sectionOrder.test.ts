// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import {
  isDefaultSectionOrder,
  moveSection,
  orderSections,
  resolveSectionOrder,
  SECTION_PRIORITY,
  selectSectionCards,
} from "./sectionOrder";

describe("sectionOrder", () => {
  it("draws all available sections in the default order when nothing is saved", () => {
    expect(selectSectionCards(["budget", "debt", "savings", "pension", "mortgage"])).toEqual([
      "debt",
      "mortgage",
      "savings",
      "pension",
      "budget",
    ]);
    expect(selectSectionCards(["budget", "tax"])).toEqual(["tax", "budget"]);
  });

  it("has no Accounts section: Home's hero and Your accounts link are its way in", () => {
    expect(SECTION_PRIORITY).not.toContain("accounts");
  });

  it("orders the panel's rows the same way the cards are drawn", () => {
    const order = resolveSectionOrder(["budget", "debt"]);
    const ticked = ["budget", "debt", "pension", "tax"] as const;
    const rows = orderSections(["budget", "debt", "savings", "pension", "tax"], order);
    const shown = selectSectionCards([...ticked], order);
    expect(shown).toEqual(rows.filter((k) => (ticked as ReadonlyArray<string>).includes(k)));
  });
});

describe("resolveSectionOrder", () => {
  it("is the default order when nothing is saved", () => {
    expect(resolveSectionOrder(null)).toEqual([...SECTION_PRIORITY]);
    expect(resolveSectionOrder(undefined)).toEqual([...SECTION_PRIORITY]);
    expect(resolveSectionOrder([])).toEqual([...SECTION_PRIORITY]);
  });

  it("keeps the saved order and puts sections it does not name at the end, in default order", () => {
    // Saved: budget, pension. The rest follow in SECTION_PRIORITY order: debt, mortgage,
    // savings, tax.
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

  it("orders cards by the saved order", () => {
    const order = resolveSectionOrder(["budget", "tax"]);
    expect(selectSectionCards(["debt", "tax", "budget"], order)).toEqual(["budget", "tax", "debt"]);
  });
});

describe("moveSection", () => {
  const order = [...SECTION_PRIORITY];

  it("moves a section one place up or down", () => {
    expect(moveSection(order, "mortgage", -1).slice(0, 3)).toEqual(["mortgage", "debt", "savings"]);
    expect(moveSection(order, "mortgage", 1).slice(0, 3)).toEqual(["debt", "savings", "mortgage"]);
  });

  it("leaves the order alone at either end", () => {
    expect(moveSection(order, "debt", -1)).toEqual(order);
    expect(moveSection(order, "budget", 1)).toEqual(order);
  });

  it("does not change the order it was given", () => {
    const before = [...order];
    moveSection(order, "tax", -1);
    expect(order).toEqual(before);
  });

  it("can tell the default order", () => {
    expect(isDefaultSectionOrder(order)).toBe(true);
    expect(isDefaultSectionOrder(moveSection(order, "tax", -1))).toBe(false);
  });
});

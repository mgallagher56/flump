import { describe, expect, it } from "vite-plus/test";
import { isPartCounted, togglePart } from "./left-out.js";
import type { HomeChartPart } from "./types.js";

const account = (key: string, group: string): HomeChartPart => ({
  key,
  name: key,
  amount: 1,
  owed: false,
  group,
});
const isa = account("isa", "savings");
const saver = account("saver", "savings");
const savings = {
  key: "savings",
  name: null,
  amount: 2,
  owed: false,
  within: [isa, saver],
} satisfies HomeChartPart;
const cash = { ...savings, key: "cash", within: [account("current", "cash")] };
const parts = [savings, cash];

describe("isPartCounted", () => {
  it.each<[string, HomeChartPart, Array<string>, boolean]>([
    ["with nothing left out", savings, [], true],
    ["with one of its accounts left out", savings, ["isa"], true],
    ["with every account left out", savings, ["isa", "saver"], false],
    ["left out itself", savings, ["savings"], false],
    ["an account whose group is left out", isa, ["savings"], false],
    ["an account beside one that is left out", isa, ["saver"], true],
  ])("a part %s", (_, part, leftOut, counted) => {
    expect(isPartCounted(part, leftOut)).toBe(counted);
  });
});

describe("togglePart", () => {
  it("takes a group out whole, forgetting its single accounts", () => {
    expect(togglePart(parts, ["isa", "cash"], "savings")).toEqual(["cash", "savings"]);
  });

  it("puts a group back whole", () => {
    expect(togglePart(parts, ["savings", "cash"], "savings")).toEqual(["cash"]);
    expect(togglePart(parts, ["isa", "saver"], "savings")).toEqual([]);
  });

  it("takes one account out and puts it back", () => {
    expect(togglePart(parts, [], "isa")).toEqual(["isa"]);
    expect(togglePart(parts, ["isa"], "isa")).toEqual([]);
  });

  it("puts back only the account chosen from a group left out whole", () => {
    expect(togglePart(parts, ["savings"], "isa")).toEqual(["saver"]);
    expect(togglePart([isa, saver], ["savings"], "isa")).toEqual(["saver"]);
  });

  it("keeps what is left out when the part is not in the chart", () => {
    expect(togglePart(parts, ["gone"], "missing")).toEqual(["gone"]);
  });
});

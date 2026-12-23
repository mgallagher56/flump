// @vitest-environment node
import fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";
import {
  SPLIT_BILL_EXAMPLE,
  SPLIT_BILL_LIMITS,
  splitBillTool,
} from "./calculator-tools-split-bill.js";

const peopleFor = (people: number) => splitBillTool({ bill: 10, tipPercent: 0, people }).people;
const pennies = (amount: number) => Math.round(amount * 100);

describe("splitBillTool", () => {
  it("starts with no tip: £80 between 4 is £20 each", () => {
    expect(splitBillTool(SPLIT_BILL_EXAMPLE)).toMatchObject({ tip: 0, total: 80, each: 20 });
  });

  it("adds the tip before sharing: £80 and 10% between 4 is £22 each", () => {
    expect(splitBillTool({ bill: 80, tipPercent: 10, people: 4 })).toEqual({
      people: 4,
      tip: 8,
      total: 88,
      each: 22,
      payOneMore: 0,
    });
  });

  it("says how many pay a penny more when it does not divide evenly", () => {
    // £100 between 3: £33.33 each leaves 1p.
    expect(splitBillTool({ bill: 100, tipPercent: 0, people: 3 })).toEqual({
      people: 3,
      tip: 0,
      total: 100,
      each: 33.33,
      payOneMore: 1,
    });
    expect(splitBillTool({ bill: 0.05, tipPercent: 0, people: 3 })).toMatchObject({
      each: 0.01,
      payOneMore: 2,
    });
  });

  it("rounds the tip to the nearest penny, half a penny up", () => {
    // 12.5% of £84.60 is £10.575.
    expect(splitBillTool({ bill: 84.6, tipPercent: 12.5, people: 2 })).toMatchObject({
      tip: 10.58,
      total: 95.18,
      each: 47.59,
    });
    // 12.5% of £84.58 is £10.5725.
    expect(splitBillTool({ bill: 84.58, tipPercent: 12.5, people: 2 }).tip).toBe(10.57);
    // 8.25% is kept to two decimal places: £8.25 on £100, not £8.30.
    expect(splitBillTool({ bill: 100, tipPercent: 8.25, people: 2 }).tip).toBe(8.25);
  });

  it("reads empty and negative entries as nothing to pay, between two", () => {
    const nothing = { people: 2, tip: 0, total: 0, each: 0, payOneMore: 0 };
    expect(splitBillTool({ bill: null, tipPercent: null, people: null })).toEqual(nothing);
    expect(splitBillTool({ bill: -5, tipPercent: -5, people: -5 })).toEqual(nothing);
    expect(splitBillTool({ bill: 10, tipPercent: null, people: 2 }).total).toBe(10);
  });

  it("holds people to whole numbers from 2 to 50", () => {
    expect([1, 2, 2.6, 50, 51].map(peopleFor)).toEqual([2, 2, 3, 50, 50]);
  });

  it("always adds up to the bill and the tip, to the penny", () => {
    const { bill, tipPercent, people } = SPLIT_BILL_LIMITS;
    fc.assert(
      fc.property(
        fc.integer({ min: bill.min * 100, max: bill.max * 100 }),
        fc.integer({ min: tipPercent.min * 10, max: tipPercent.max * 10 }),
        fc.integer({ min: people.min, max: people.max }),
        (billPennies, tipTenths, sharing) => {
          const tool = splitBillTool({
            bill: billPennies / 100,
            tipPercent: tipTenths / 10,
            people: sharing,
          });
          expect(pennies(tool.each) * tool.people + tool.payOneMore).toBe(pennies(tool.total));
          expect(pennies(tool.total)).toBe(billPennies + pennies(tool.tip));
          expect(tool.payOneMore).toBeGreaterThanOrEqual(0);
          expect(tool.payOneMore).toBeLessThan(tool.people);
        },
      ),
    );
  });
});

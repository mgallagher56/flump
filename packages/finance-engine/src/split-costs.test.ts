import { describe, expect, it } from "vite-plus/test";
import {
  addIdFor,
  convertCost,
  groupBalances,
  groupChanges,
  groupStanding,
  lastRate,
  hasRatesFor,
  isSameCost,
  keepTyped,
  offeredRate,
  percentageSplit,
  MAX_SHARES,
  sentAdds,
  settleUp,
  splitCost,
  typePercentage,
} from "./split-costs.js";
import type { CostDetails, GroupCost, SentAdd, SplitCostInput, TypedCost } from "./split-costs.js";

const equal = (amount: number, people: Array<string>, costId = "c"): SplitCostInput => ({
  costId,
  amount,
  method: "equal",
  people: people.map((personId) => ({ personId })),
});

function partsOf(input: SplitCostInput): Record<string, number> {
  const result = splitCost(input);
  if (!result.ok) {
    throw new Error(`not split: ${result.problem.code}`);
  }
  return Object.fromEntries(result.parts.map((part) => [part.personId, part.amount]));
}

const amounts = (input: SplitCostInput) => Object.values(partsOf(input)).sort((a, b) => a - b);

const withShares = (shares: number | null | undefined) =>
  splitCost({
    costId: "c",
    amount: 10,
    method: "shares",
    people: [{ personId: "a", shares }],
  });

const exact = (...parts: Array<number | null | undefined>): SplitCostInput => ({
  costId: "c",
  amount: 50,
  method: "exact",
  people: parts.map((amount, index) => ({ personId: `p${index}`, amount })),
});

const fiverOf = (paidBy: string, personId: string): GroupCost => ({
  paidBy,
  amount: 5,
  parts: [{ personId, amount: 5 }],
});

const settle = (balances: Record<string, number>) =>
  settleUp(Object.entries(balances).map(([personId, balance]) => ({ personId, balance })));

describe("splitCost, equally", () => {
  it("gives everyone the same when it divides", () => {
    // 480 / 4 = 120
    expect(partsOf(equal(480, ["you", "priya", "tom", "sam"]))).toEqual({
      you: 120,
      priya: 120,
      tom: 120,
      sam: 120,
    });
  });

  it("gives the odd pennies to as many people as there are pennies", () => {
    // 9650p / 4 = 2412p each, 2p over: two people pay 24.13
    expect(amounts(equal(96.5, ["you", "priya", "tom", "sam"]))).toEqual([
      24.12, 24.12, 24.13, 24.13,
    ]);
    // 1000p / 3 = 333p each, 1p over
    expect(amounts(equal(10, ["a", "b", "c"]))).toEqual([3.33, 3.33, 3.34]);
  });

  it("splits less than a penny each: 2p between three", () => {
    expect(amounts(equal(0.02, ["a", "b", "c"]))).toEqual([0, 0.01, 0.01]);
  });

  it("gives one person the whole cost", () => {
    expect(partsOf(equal(12.34, ["a"]))).toEqual({ a: 12.34 });
  });

  it("lists the parts by person id, whatever order the people come in", () => {
    const one = splitCost(equal(10, ["b", "c", "a"]));
    const other = splitCost(equal(10, ["a", "b", "c"]));
    expect(one).toEqual(other);
    expect(one.ok && one.parts.map((part) => part.personId)).toEqual(["a", "b", "c"]);
  });

  it("moves the odd penny between people from cost to cost, and each person takes some", () => {
    const takers = { a: 0, b: 0, c: 0 };
    for (let cost = 0; cost < 300; cost += 1) {
      const parts = partsOf(equal(10, ["a", "b", "c"], `cost-${cost}`));
      for (const id of ["a", "b", "c"] as const) {
        takers[id] += parts[id] === 3.34 ? 1 : 0;
      }
    }
    // One taker a cost, 300 costs: about 100 each. Nobody far from a third.
    expect(takers.a + takers.b + takers.c).toBe(300);
    expect(Math.min(...Object.values(takers))).toBeGreaterThan(70);
  });

  it("picks who takes the odd penny from the cost's id, the same in every version of Flump", () => {
    // FNV-1a of the id, worked out outside this code, over three people: trip-1 is 3993263260 and
    // leaves 1 (b), trip-3 is 4026818498 and leaves 2 (c). A saved cost must not change its parts
    // when it is opened on another device, so these never change.
    expect(partsOf(equal(10, ["a", "b", "c"], "trip-1"))).toEqual({ a: 3.33, b: 3.34, c: 3.33 });
    expect(partsOf(equal(10, ["a", "b", "c"], "trip-3"))).toEqual({ a: 3.33, b: 3.33, c: 3.34 });
    // Two odd pennies go to the next person along too, back round to the start of the list.
    expect(partsOf(equal(0.02, ["a", "b", "c"], "trip-1"))).toEqual({ a: 0, b: 0.01, c: 0.01 });
    expect(partsOf(equal(0.02, ["a", "b", "c"], "trip-3"))).toEqual({ a: 0.01, b: 0, c: 0.01 });
  });
});

describe("splitCost, by shares", () => {
  it("gives a couple two parts of three", () => {
    // 90 / 3 shares = 30 a share
    expect(
      partsOf({
        costId: "c",
        amount: 90,
        method: "shares",
        people: [
          { personId: "couple", shares: 2 },
          { personId: "sam", shares: 1 },
        ],
      }),
    ).toEqual({ couple: 60, sam: 30 });
  });

  it("gives the odd penny to whoever lost most in the rounding, whatever the id", () => {
    // 100p by 1 and 2: 33.33p and 66.67p. Rounded down, 1p is over; the 0.67 loses most.
    for (const costId of ["c", "d", "e", "f"]) {
      expect(
        partsOf({
          costId,
          amount: 1,
          method: "shares",
          people: [
            { personId: "a", shares: 1 },
            { personId: "b", shares: 2 },
          ],
        }),
      ).toEqual({ a: 0.33, b: 0.67 });
    }
  });

  it("shares the last odd penny fairly between those who tie for it, and only them", () => {
    // 5p over 6 shares: a and b lose 5/6 of a penny, c and d get 1p and lose 4/6. Three pennies are
    // over: a and b take one each, and c and d tie for the last. FNV-1a over those two: trip-1
    // leaves 0 (c), trip-2 leaves 1 (d).
    const people = [
      { personId: "a", shares: 1 },
      { personId: "b", shares: 1 },
      { personId: "c", shares: 2 },
      { personId: "d", shares: 2 },
    ];
    const split = (costId: string) => partsOf({ costId, amount: 0.05, method: "shares", people });
    expect(split("trip-1")).toEqual({ a: 0.01, b: 0.01, c: 0.02, d: 0.01 });
    expect(split("trip-2")).toEqual({ a: 0.01, b: 0.01, c: 0.01, d: 0.02 });
  });

  it("takes shares from 1 to the most allowed, and refuses either side", () => {
    expect(withShares(1)).toEqual({ ok: true, parts: [{ personId: "a", amount: 10 }] });
    expect(withShares(MAX_SHARES)).toEqual({ ok: true, parts: [{ personId: "a", amount: 10 }] });
    for (const shares of [0, -1, 1.5, MAX_SHARES + 1, Number.NaN, null, undefined]) {
      expect(withShares(shares)).toEqual({ ok: false, problem: { code: "shares" } });
    }
  });

  it("stays exact at the largest amount and shares", () => {
    // 999,999,999,999p over 1,003 shares: 1,000 of them are 997,008,973,079p and 763/1003 over,
    // 3 of them are 2,991,026,919p and 240/1003 over. The odd penny goes to the larger remainder.
    expect(
      partsOf({
        costId: "c",
        amount: 9_999_999_999.99,
        method: "shares",
        people: [
          { personId: "a", shares: 1000 },
          { personId: "b", shares: 3 },
        ],
      }),
    ).toEqual({ a: 9_970_089_730.8, b: 29_910_269.19 });
  });
});

describe("splitCost, exact amounts", () => {
  it("keeps the amounts typed, zero included", () => {
    expect(partsOf(exact(32.15, 17.85, 0))).toEqual({ p0: 32.15, p1: 17.85, p2: 0 });
  });

  it("lists the parts by person id", () => {
    const result = splitCost({
      costId: "c",
      amount: 5,
      method: "exact",
      people: [
        { personId: "b", amount: 2 },
        { personId: "a", amount: 3 },
      ],
    });
    expect(result).toEqual({
      ok: true,
      parts: [
        { personId: "a", amount: 3 },
        { personId: "b", amount: 2 },
      ],
    });
  });

  it("reads a typed -0 as zero", () => {
    expect(partsOf(exact(50, -0))).toEqual({ p0: 50, p1: 0 });
  });

  it("says how much is left to give out, or how much is too much", () => {
    // 50 - 49.99 = 0.01; 50 - 50.01 = -0.01
    expect(splitCost(exact(49.99))).toEqual({ ok: false, problem: { code: "total", left: 0.01 } });
    expect(splitCost(exact(30, 20.01))).toEqual({
      ok: false,
      problem: { code: "total", left: -0.01 },
    });
  });

  it("refuses a missing, negative or part-penny amount", () => {
    for (const bad of [null, undefined, -0.01, 0.005, Number.NaN]) {
      expect(splitCost(exact(50, bad))).toEqual({ ok: false, problem: { code: "part" } });
    }
  });
});

describe("splitCost refuses", () => {
  it("an amount that is not one", () => {
    for (const amount of [0, -5, 1.005, Number.NaN, Number.POSITIVE_INFINITY, 10_000_000_000]) {
      expect(splitCost(equal(amount, ["a"]))).toEqual({ ok: false, problem: { code: "amount" } });
    }
    expect(partsOf(equal(0.01, ["a"]))).toEqual({ a: 0.01 });
  });

  it("nobody, and the same person twice", () => {
    expect(splitCost(equal(5, []))).toEqual({ ok: false, problem: { code: "nobody" } });
    expect(splitCost(equal(5, ["a", "b", "a"]))).toEqual({
      ok: false,
      problem: { code: "duplicate" },
    });
  });
});

describe("convertCost", () => {
  it("divides by what one unit of the group's currency buys", () => {
    // 30 euros at 1.16 to the pound: 25.862 -> 25.86
    expect(convertCost(30, 1.16)).toBe(25.86);
    // 5,000 yen at 190 to the pound: 26.3157 -> 26.32
    expect(convertCost(5000, 190)).toBe(26.32);
  });

  it("rounds half a penny up", () => {
    // 0.25 / 2 = 0.125 -> 0.13; 0.24 / 2 = 0.12
    expect(convertCost(0.25, 2)).toBe(0.13);
    expect(convertCost(0.24, 2)).toBe(0.12);
    // 0.07 / 0.56 = 0.125 -> 0.13; 723.87 / 0.56 = 1292.625 -> 1292.63 (neither is exact in a
    // computer's own division)
    expect(convertCost(0.07, 0.56)).toBe(0.13);
    expect(convertCost(723.87, 0.56)).toBe(1292.63);
  });

  it("stays exact for the large amounts of rupiah and dong", () => {
    // 90,072,171 / 27,705.605705 = 3251.0450036 -> 3251.05
    // 58,257,384.73 / 0.012531 = 4649061106.8549996 -> 4649061106.85
    expect(convertCost(90_072_171, 27_705.605705)).toBe(3251.05);
    expect(convertCost(58_257_384.73, 0.012531)).toBe(4_649_061_106.85);
  });

  it("takes a rate with six decimal places and refuses seven", () => {
    // 100 / 1.163421 = 85.953408 -> 85.95
    expect(convertCost(100, 1.163421)).toBe(85.95);
    expect(convertCost(100, 1.1634215)).toBeNull();
  });

  it("is null for figures it cannot use, or that come to nothing", () => {
    for (const [amount, rate] of [
      [0, 1.2],
      [-3, 1.2],
      [3.005, 1.2],
      [3, 0],
      [3, -1],
      [-3, -1],
      [3, Number.NaN],
      [3, Number.POSITIVE_INFINITY],
      // 1p at 3 to one is a third of a penny
      [0.01, 3],
      // 5 billion at a rate of a half is 10 billion, one over the most a cost can be
      [5_000_000_000, 0.5],
    ] as const) {
      expect(convertCost(amount, rate)).toBeNull();
    }
    // 1p at 2 to one is half a penny, which goes up
    expect(convertCost(0.01, 2)).toBe(0.01);
  });
});

/** The plan's worked example: a flat, a dinner and a taxi Sam did not take. */
const GROUP = ["you", "priya", "tom", "sam"];
const COSTS: Array<GroupCost> = [
  {
    paidBy: "priya",
    amount: 480,
    parts: GROUP.map((personId) => ({ personId, amount: 120 })),
  },
  {
    paidBy: "you",
    amount: 96.5,
    parts: [
      { personId: "you", amount: 24.13 },
      { personId: "priya", amount: 24.13 },
      { personId: "tom", amount: 24.12 },
      { personId: "sam", amount: 24.12 },
    ],
  },
  {
    paidBy: "tom",
    amount: 25.8,
    parts: ["you", "priya", "tom"].map((personId) => ({ personId, amount: 8.6 })),
  },
];

describe("groupBalances", () => {
  it("works out the Lisbon example", () => {
    // you:   paid 96.50, cost 120 + 24.13 + 8.60 = 152.73, balance -56.23
    // priya: paid 480,   cost 152.73, balance +327.27
    // tom:   paid 25.80, cost 120 + 24.12 + 8.60 = 152.72, balance -126.92
    // sam:   paid 0,     cost 120 + 24.12 = 144.12, balance -144.12
    expect(groupBalances(GROUP, COSTS, [])).toEqual([
      { personId: "you", paid: 96.5, cost: 152.73, balance: -56.23 },
      { personId: "priya", paid: 480, cost: 152.73, balance: 327.27 },
      { personId: "tom", paid: 25.8, cost: 152.72, balance: -126.92 },
      { personId: "sam", paid: 0, cost: 144.12, balance: -144.12 },
    ]);
  });

  it("counts a payment in the balance only, not in what anyone paid or their cost", () => {
    // you send priya 20 of 56.23: -36.23 left; priya is owed 307.27
    const [you, priya] = groupBalances(GROUP, COSTS, [{ from: "you", to: "priya", amount: 20 }]);
    expect(you).toEqual({ personId: "you", paid: 96.5, cost: 152.73, balance: -36.23 });
    expect(priya).toEqual({ personId: "priya", paid: 480, cost: 152.73, balance: 307.27 });
  });

  it("is zero for everyone in a group with no costs, and empty for nobody", () => {
    expect(groupBalances(["a", "b"], [], [])).toEqual([
      { personId: "a", paid: 0, cost: 0, balance: 0 },
      { personId: "b", paid: 0, cost: 0, balance: 0 },
    ]);
    expect(groupBalances([], [], [])).toEqual([]);
  });

  it("refuses someone outside the group, as payer, sharer, sender or receiver", () => {
    const outside = "names someone outside the group";
    expect(() => groupBalances(["a"], [fiverOf("x", "a")], [])).toThrow(outside);
    expect(() => groupBalances(["a"], [fiverOf("a", "x")], [])).toThrow(outside);
    expect(() => groupBalances(["a"], [], [{ from: "x", to: "a", amount: 5 }])).toThrow(outside);
    expect(() => groupBalances(["a"], [], [{ from: "a", to: "x", amount: 5 }])).toThrow(outside);
  });

  it("refuses parts that do not add up, and part pennies", () => {
    const parts = [{ personId: "a", amount: 4.99 }];
    expect(() => groupBalances(["a"], [{ paidBy: "a", amount: 5, parts }], [])).toThrow(
      "do not add up to its amount",
    );
    expect(() => groupBalances(["a"], [{ paidBy: "a", amount: 4.995, parts }], [])).toThrow(
      "at most two decimal places",
    );
  });
});

describe("settleUp", () => {
  it("settles the Lisbon example in three payments, largest first", () => {
    expect(settleUp(groupBalances(GROUP, COSTS, []))).toEqual([
      { from: "sam", to: "priya", amount: 144.12 },
      { from: "tom", to: "priya", amount: 126.92 },
      { from: "you", to: "priya", amount: 56.23 },
    ]);
  });

  it("matches people who owe exactly what someone is owed before anyone else", () => {
    // Largest first alone sends c's 6 to a, and takes four payments: c to a 6, d to b 4, e to b 2
    // and e to a 1.
    expect(settle({ a: 7, b: 6, c: -6, d: -4, e: -3 })).toEqual([
      { from: "c", to: "b", amount: 6 },
      { from: "d", to: "a", amount: 4 },
      { from: "e", to: "a", amount: 3 },
    ]);
  });

  it("carries on with what is left after each payment", () => {
    // d owes 10: 6 to a clears a, the last 4 to b clears both
    expect(settle({ a: 6, b: 4, d: -10 })).toEqual([
      { from: "d", to: "a", amount: 6 },
      { from: "d", to: "b", amount: 4 },
    ]);
  });

  it("looks again for whoever is owed the most, and owes the most, after each payment", () => {
    // c sends a 10 of 12, so b's 7 is now the most owed: d's 9 goes 7 to b, then 2 to a.
    expect(settle({ a: 12, b: 7, c: -10, d: -9 })).toEqual([
      { from: "c", to: "a", amount: 10 },
      { from: "d", to: "b", amount: 7 },
      { from: "d", to: "a", amount: 2 },
    ]);
    // c sends a 10 of its 12, so d's 7 is now the most owing: it goes to b, then c's last 2.
    expect(settle({ a: 10, b: 9, c: -12, d: -7 })).toEqual([
      { from: "c", to: "a", amount: 10 },
      { from: "d", to: "b", amount: 7 },
      { from: "c", to: "b", amount: 2 },
    ]);
  });

  it("gives the same list whatever order the balances come in, ties by person id", () => {
    const expected = [
      { from: "c", to: "a", amount: 5 },
      { from: "d", to: "b", amount: 5 },
    ];
    expect(settle({ a: 5, b: 5, c: -5, d: -5 })).toEqual(expected);
    expect(settle({ d: -5, b: 5, c: -5, a: 5 })).toEqual(expected);
  });

  it("settles balances larger than one cost can be", () => {
    // Two costs of 9,999,999,999.99, both paid by a for b: b owes 19,999,999,999.98
    const cost = {
      paidBy: "a",
      amount: 9_999_999_999.99,
      parts: [{ personId: "b", amount: 9_999_999_999.99 }],
    };
    const list = settleUp(groupBalances(["a", "b"], [cost, cost], []));
    expect(list).toEqual([{ from: "b", to: "a", amount: 19_999_999_999.98 }]);
    expect(groupBalances(["a", "b"], [cost, cost], list).map((row) => row.balance)).toEqual([0, 0]);
  });

  it("is empty when everyone is settled, and for nobody", () => {
    expect(settle({ a: 0, b: 0 })).toEqual([]);
    expect(settle({})).toEqual([]);
  });

  it("refuses balances that do not add up to zero", () => {
    expect(() => settle({ a: 5, b: -4.99 })).toThrow("do not add up to zero");
  });
});

describe("groupStanding", () => {
  const people = [{ id: "sam" }, { id: "priya" }, { id: "tom" }];
  const third = (amount: number) => people.map(({ id }) => ({ personId: id, amount }));
  const flat = { paidBy: "sam", amount: 90, parts: third(30) };
  const taxi = { paidBy: "priya", amount: 15, parts: third(5) };

  it("gives the reader's line, the total and how to settle", () => {
    // Everyone's part is 35. Sam paid 90 (+55), Priya 15 (-20), Tom nothing (-35).
    const group = { you: "priya", people, costs: [flat, taxi], payments: [] };
    const standing = groupStanding(group);
    expect(standing.total).toBe(105);
    expect(standing.you).toEqual({ personId: "priya", paid: 15, cost: 35, balance: -20 });
    expect(standing.balances.map((row) => row.balance)).toEqual([55, -20, -35]);
    expect(standing.toSettle).toEqual([
      { from: "tom", to: "sam", amount: 35 },
      { from: "priya", to: "sam", amount: 20 },
    ]);
    expect(standing.allSettled).toBe(false);
    expect(groupStanding({ ...group, payments: standing.toSettle })).toMatchObject({
      you: { cost: 35, balance: 0 },
      toSettle: [],
      allSettled: true,
    });
  });

  it("is not settled before there is a cost", () => {
    const standing = groupStanding({ you: "sam", people, costs: [], payments: [] });
    expect(standing).toMatchObject({ total: 0, toSettle: [], allSettled: false });
  });

  it("refuses a reader who is not in the group", () => {
    expect(() => groupStanding({ you: "jo", people, costs: [], payments: [] })).toThrow(
      "the reader is not in the group",
    );
  });
});

describe("groupChanges", () => {
  const sam = { id: "sam", hasFlump: true };
  const priya = { id: "priya", hasFlump: false };
  const tom = { id: "tom", hasFlump: false };
  const bare = { you: "sam", people: [sam, priya, tom], costs: [], payments: [] };
  const taxi = { paidBy: "sam", amount: 10, parts: [{ personId: "priya", amount: 10 }] };

  it("counts who paid, who shares and who is in a payment as in use, and nobody else", () => {
    const payments = [{ from: "tom", to: "sam", amount: 1 }];
    const people = [sam, priya, tom, { id: "ana", hasFlump: false }];
    const { inUse } = groupChanges({ ...bare, people, costs: [taxi], payments }, []);
    expect(inUse).toEqual(new Set(["priya", "sam", "tom"]));
    expect([...groupChanges({ ...bare, payments }, []).inUse]).toEqual(["tom", "sam"]);
  });

  it("lets the currency change only while no amount was ever typed", () => {
    const can = (group: Partial<typeof bare>, activity: Array<{ costId: string | null }> = []) =>
      groupChanges({ ...bare, ...group }, activity).canChangeCurrency;
    expect(can({})).toBe(true);
    expect(can({}, [{ costId: null }])).toBe(true);
    // Added and then deleted: it can still be put back.
    expect(can({}, [{ costId: null }, { costId: "taxi" }])).toBe(false);
    expect(groupChanges({ ...bare, costs: [taxi] }, []).canChangeCurrency).toBe(false);
    const payments = [{ from: "tom", to: "sam", amount: 1 }];
    expect(groupChanges({ ...bare, payments }, []).canChangeCurrency).toBe(false);
  });

  it("says leaving deletes the group only when nobody else has an account", () => {
    expect(groupChanges(bare, []).leavingDeletes).toBe(true);
    const people = [sam, { id: "priya", hasFlump: true }];
    expect(groupChanges({ ...bare, people }, []).leavingDeletes).toBe(false);
  });
});

const foreign = (createdAt: string, currency: string, rate: number | null) => ({
  createdAt,
  original: { currency, rate },
});

describe("lastRate", () => {
  it("is the newest rate typed for that currency, wherever it is in the list", () => {
    const costs = [
      foreign("2026-12-02T10:00:00.000Z", "EUR", 1.15),
      foreign("2026-12-03T10:00:00.000Z", "EUR", 1.16),
      foreign("2026-12-01T10:00:00.000Z", "EUR", 1.14),
      foreign("2026-12-04T10:00:00.000Z", "USD", 1.3),
      // The person typed what their bank charged, so there is no rate to use again.
      foreign("2026-12-05T10:00:00.000Z", "EUR", null),
      { createdAt: "2026-12-06T10:00:00.000Z", original: null },
    ];
    expect(lastRate(costs, "EUR")).toBe(1.16);
    expect(lastRate(costs, "USD")).toBe(1.3);
    expect(lastRate(costs, "JPY")).toBeNull();
    expect(lastRate([], "EUR")).toBeNull();
  });

  it("takes the first in the list of two costs added at the same moment", () => {
    const at = "2026-12-02T10:00:00.000Z";
    expect(lastRate([foreign(at, "EUR", 1.15), foreign(at, "EUR", 1.16)], "EUR")).toBe(1.15);
  });
});

describe("hasRatesFor", () => {
  it("goes back as far as the limit, and covers a day still to come", () => {
    expect(hasRatesFor("2025-12-21", "2026-12-22", 366)).toBe(true);
    expect(hasRatesFor("2025-12-20", "2026-12-22", 366)).toBe(false);
    expect(hasRatesFor("2027-01-09", "2026-12-22", 366)).toBe(true);
    // A year half typed.
    expect(hasRatesFor("0202-12-22", "2026-12-22", 366)).toBe(false);
  });
});

describe("offeredRate", () => {
  const lookup = { day: "2026-12-18", rates: { EUR: 1, GBP: 0.8 } };
  const costs = [foreign("2026-12-02T10:00:00.000Z", "EUR", 1.16)];
  const ask = { typed: null, lookup, costs, group: "GBP", other: "EUR" };

  it("is the day's rate, and says the day", () => {
    expect(offeredRate(ask)).toEqual({ from: "day", rate: 1.25, day: "2026-12-18" });
  });

  it("is what was typed over anything looked up, even when that is nothing yet", () => {
    expect(offeredRate({ ...ask, typed: { rate: 1.2 } })).toEqual({ from: "typed", rate: 1.2 });
    expect(offeredRate({ ...ask, typed: { rate: null } })).toEqual({ from: "typed", rate: null });
    expect(offeredRate({ ...ask, typed: { rate: 1.2 }, lookup: "looking" }).from).toBe("typed");
  });

  it("waits for the day's rate, so a rate from another day never flashes past", () => {
    expect(offeredRate({ ...ask, lookup: "looking" })).toEqual({ from: "looking", rate: null });
  });

  it("falls back to the rate last used in the group, then to none", () => {
    const last = { from: "last", rate: 1.16 };
    expect(offeredRate({ ...ask, lookup: null })).toEqual(last);
    expect(offeredRate({ ...ask, lookup: { day: null, rates: null } })).toEqual(last);
    expect(offeredRate({ ...ask, lookup: { day: null, rates: lookup.rates } })).toEqual(last);
    expect(offeredRate({ ...ask, lookup: { ...lookup, rates: { EUR: 1 } } })).toEqual(last);
    expect(offeredRate({ ...ask, lookup: null, costs: [] })).toEqual({
      from: "nowhere",
      rate: null,
    });
  });
});

describe("a cost form somebody else's change met", () => {
  const opened: CostDetails & { id: string; updatedAt: string } = {
    id: "c",
    what: "Dinner",
    amount: 30,
    original: null,
    paidBy: "a",
    date: "2026-12-20",
    method: "equal",
    parts: [
      { personId: "a", amount: 15, shares: null },
      { personId: "b", amount: 15, shares: null },
    ],
    updatedAt: "1",
  };
  /** The form as it opened: it sends no amounts or shares for an equal split, in its own order. */
  const untouched: TypedCost = {
    what: "Dinner",
    amount: 30,
    paidBy: "a",
    date: "2026-12-20",
    method: "equal",
    people: [{ personId: "b" }, { personId: "a" }],
  };
  const latest = {
    ...opened,
    what: "Late dinner",
    amount: 40,
    original: { amount: 46.4, currency: "EUR", rate: 1.16 },
    paidBy: "b",
    date: "2026-12-21",
    method: "shares" as const,
    parts: [
      { personId: "a", amount: 10, shares: 1 },
      { personId: "b", amount: 30, shares: 3 },
    ],
    updatedAt: "2",
  };

  it("takes everything from the latest when nothing was changed in the form", () => {
    expect(keepTyped(opened, latest, untouched)).toEqual(latest);
  });

  it.each([
    ["the name", { what: "Tapas" }, { what: "Tapas" }],
    ["who paid", { paidBy: "c" }, { paidBy: "c" }],
    ["the date", { date: "2026-12-19" }, { date: "2026-12-19" }],
    ["the amount, with the currency it was in", { amount: 35 }, { amount: 35, original: null }],
    [
      "a currency",
      { original: { amount: 30, currency: "USD", rate: null } },
      { amount: 30, original: { amount: 30, currency: "USD", rate: null } },
    ],
    [
      "who it is split between, with how",
      { people: [{ personId: "a" }] },
      { method: "equal", parts: [{ personId: "a", amount: 0, shares: null }] },
    ],
    [
      "how it is split",
      {
        method: "exact" as const,
        people: [
          { personId: "a", amount: 10 },
          { personId: "b", amount: 20 },
        ],
      },
      {
        method: "exact",
        parts: [
          { personId: "a", amount: 10, shares: null },
          { personId: "b", amount: 20, shares: null },
        ],
      },
    ],
  ])("keeps %s, and takes the rest from the latest", (_, typed, kept) => {
    expect(keepTyped(opened, latest, { ...untouched, ...typed })).toEqual({ ...latest, ...kept });
  });

  it.each([
    ["shares", { shares: 1 }, { shares: 2 }],
    ["exact", { amount: 15 }, { amount: 16 }],
  ] as const)("sees a changed part when split by %s", (method, same, other) => {
    const saved = {
      ...opened,
      method,
      parts: opened.parts.map((p) => ({ ...p, shares: method === "shares" ? 1 : null })),
    };
    const form = (b: object): TypedCost => ({
      ...untouched,
      method,
      people: [
        { personId: "a", ...same },
        { personId: "b", ...b },
      ],
    });
    expect(keepTyped(saved, latest, form(same)).parts).toEqual(latest.parts);
    expect(keepTyped(saved, latest, form(other)).parts[1]).toMatchObject(other);
  });

  it("knows the same cost typed again, and one that differs in anything", () => {
    expect(isSameCost(untouched, { ...untouched, original: null })).toBe(true);
    const changes: Array<Partial<TypedCost>> = [
      { what: "Tapas" },
      { amount: 31 },
      { original: { amount: 30, currency: "EUR", rate: 1 } },
      { paidBy: "b" },
      { date: "2026-12-21" },
      { people: [{ personId: "a" }] },
    ];
    const priced = (amount: number, paid: number): TypedCost => ({
      ...untouched,
      amount,
      original: { amount: paid, currency: "EUR", rate: null },
    });
    expect(isSameCost(priced(1, 11), priced(11, 1))).toBe(false);
    for (const change of changes) {
      expect(isSameCost(untouched, { ...untouched, ...change })).toBe(false);
    }
  });
});

const taxiLike = (id: string, what = "Taxi") => ({
  id,
  what,
  amount: 10,
  paidBy: "a",
  date: "2026-12-20",
  method: "equal" as const,
  people: [{ personId: "a" }],
});
const nextId = () => "new";
const sentAs = (...ids: Array<string>) =>
  ids.reduce<Array<SentAdd<string>>>(
    (adds, id) => sentAdds(adds, { form: `form ${id}`, cost: taxiLike(id, id) }, "none", nextId),
    [],
  );

describe("the id a new cost goes under", () => {
  it("is the form's own the first time", () => {
    expect(addIdFor([], "form", taxiLike("own"), [])).toBe("own");
    expect(addIdFor(sentAs("Taxi"), "form", taxiLike("own", "Tea"), [])).toBe("own");
  });

  it("stays the same for its form, whatever is changed in it, there or not", () => {
    for (const there of [[], [{ id: "Taxi" }]]) {
      expect(addIdFor(sentAs("Taxi"), "form Taxi", taxiLike("own", "Tea"), there)).toBe("Taxi");
    }
  });

  it("is the first one for the same cost in a new form, however many are not answered", () => {
    const adds = sentAs("Taxi", "Tea");
    expect(addIdFor(adds, "form", taxiLike("own", "Taxi"), [{ id: "Dinner" }])).toBe("Taxi");
    expect(addIdFor(adds, "form", taxiLike("own", "Tea"), [])).toBe("Tea");
    // Sent again from that form, it is still one add.
    const again = sentAdds(adds, { form: "form", cost: taxiLike("Tea", "Tea") }, "none", nextId);
    expect(again.map((add) => add.cost.id)).toEqual(["Taxi", "Tea"]);
    // There to see, so it is typed again on purpose.
    expect(addIdFor(adds, "form", taxiLike("own", "Tea"), [{ id: "Tea" }])).toBe("own");
  });

  it("is a new one once that cost was saved", () => {
    const adds = sentAdds(
      sentAs("Taxi", "Tea"),
      { form: "", cost: taxiLike("Taxi") },
      "saved",
      nextId,
    );
    expect(adds).toEqual(sentAs("Tea"));
  });

  it("is a new one after a refusal, unless the cost is there after all", () => {
    const [taxi] = sentAs("Taxi");
    if (!taxi) {
      throw new Error("nothing sent");
    }
    const adds = sentAdds([taxi], taxi, "refused", nextId);
    expect(addIdFor(adds, "form Taxi", taxiLike("own"), [])).toBe("new");
    expect(addIdFor(adds, "form Taxi", taxiLike("own"), [{ id: "Taxi" }])).toBe("Taxi");
    expect(addIdFor(adds, "form", taxiLike("own", "Taxi"), [])).toBe("own");
    // Sent again under the new one, that is the one to keep.
    const again = sentAdds(
      adds,
      { form: "form Taxi", cost: taxiLike("new", "Taxi") },
      "none",
      nextId,
    );
    expect(again).toHaveLength(1);
    expect(addIdFor(again, "form Taxi", taxiLike("own"), [])).toBe("new");
  });
});

const byShares = (shares: Record<string, number>) => ({
  method: "shares" as const,
  parts: Object.entries(shares).map(([personId, count]) => ({
    personId,
    amount: 0,
    shares: count,
  })),
});
const typed = (values: Record<string, number | null>) => new Map(Object.entries(values));
const shown = (split: ReturnType<typeof percentageSplit>) =>
  Object.fromEntries(split.people.map((p) => [p.personId, p.percentage]));

const percentageProblem = (personIds: Array<string>, values: Record<string, number | null>) =>
  percentageSplit(personIds, typed(values), null).problem;

describe("percentages", () => {
  it("shares 100 evenly, the first people taking what is over", () => {
    // 100 / 3 is 33, and 1 is over; 100 / 6 is 16, and 4 are over
    expect(shown(percentageSplit(["c", "a", "b"], typed({}), null))).toEqual({
      c: 34,
      a: 33,
      b: 33,
    });
    expect(shown(percentageSplit(["a", "b", "c", "d", "e", "f"], typed({}), null))).toEqual({
      a: 17,
      b: 17,
      c: 17,
      d: 17,
      e: 16,
      f: 16,
    });
  });

  it("shares what is left between the people with nothing typed, and saves percentages as shares", () => {
    // 100 - 55 = 45, so 23 and 22
    expect(percentageSplit(["a", "b", "c"], typed({ b: 55 }), null)).toEqual({
      people: [
        { personId: "a", percentage: 23, shares: 23 },
        { personId: "b", percentage: 55, shares: 55 },
        { personId: "c", percentage: 22, shares: 22 },
      ],
      problem: null,
    });
  });

  it("says what percentages that do not make 100 come to", () => {
    expect(percentageProblem(["a", "b", "c"], { a: 33, b: 33, c: 33 })).toEqual({
      code: "percentages",
      total: 99,
    });
    expect(percentageProblem(["a", "b", "c"], { a: 33, b: 33, c: 35 })).toEqual({
      code: "percentages",
      total: 101,
    });
    expect(percentageProblem(["a", "b", "c"], { a: 33, b: 33, c: 34 })).toBeNull();
    expect(percentageProblem(["a", "b", "c"], { a: 120 })).toEqual({
      code: "percentages",
      total: 120,
    });
  });

  it("needs at least 1% for each person", () => {
    expect(percentageProblem(["a", "b"], { a: 99 })).toBeNull();
    expect(percentageProblem(["a", "b"], { a: 100 })).toEqual({ code: "shares" });
    expect(percentageProblem(["a", "b"], { a: null })).toEqual({ code: "shares" });
    expect(percentageProblem(["a", "b"], { a: 100, b: null })).toEqual({ code: "shares" });
    expect(percentageSplit([], typed({}), null)).toEqual({ people: [], problem: null });
  });

  it("shows saved shares as whole percentages, and keeps them until something changes", () => {
    // 2 of 3 is 66.67 and 1 of 3 is 33.33: the 1 over goes to the larger remainder.
    expect(percentageSplit(["a", "b"], typed({}), byShares({ b: 2, a: 1 }))).toEqual({
      people: [
        { personId: "a", percentage: 33, shares: 1 },
        { personId: "b", percentage: 67, shares: 2 },
      ],
      problem: null,
    });
    expect(percentageSplit(["a", "b"], typed({}), byShares({ a: 1000, b: 1 }))).toEqual({
      people: [
        { personId: "a", percentage: 100, shares: 1000 },
        { personId: "b", percentage: 0, shares: 1 },
      ],
      problem: null,
    });
    const equally = { ...byShares({ a: 3, b: 1 }), method: "equal" as const };
    expect(percentageSplit(["a", "b"], typed({}), equally).people).toEqual([
      { personId: "a", percentage: 50, shares: 50 },
      { personId: "b", percentage: 50, shares: 50 },
    ]);
  });

  it("shares what is left as the cost was saved", () => {
    const saved = byShares({ a: 50, b: 30, c: 20 });
    // 60 left, 30 to 20: 36 and 24
    expect(percentageSplit(["a", "b", "c"], typed({ a: 40 }), saved)).toEqual({
      people: [
        { personId: "a", percentage: 40, shares: 40 },
        { personId: "b", percentage: 36, shares: 36 },
        { personId: "c", percentage: 24, shares: 24 },
      ],
      problem: null,
    });
    // 50 and 30 of 80 are 62.5 and 37.5: the first takes the 1 over.
    expect(percentageSplit(["a", "b"], typed({}), saved)).toEqual({
      people: [
        { personId: "a", percentage: 63, shares: 63 },
        { personId: "b", percentage: 37, shares: 37 },
      ],
      problem: null,
    });
    // Somebody new counts as the average of 50, 30 and 20, which is 33.33 of 133.33: 25%. The
    // others are 37.5, 22.5 and 15, so the first takes the 1 over.
    expect(shown(percentageSplit(["a", "b", "c", "d"], typed({}), saved))).toEqual({
      a: 38,
      b: 22,
      c: 15,
      d: 25,
    });
    // The same number of people, one of them new: 150, 90 and 100 of 340.
    expect(shown(percentageSplit(["a", "b", "d"], typed({}), saved))).toEqual({
      a: 44,
      b: 27,
      d: 29,
    });
  });

  it("gives the other of two people the rest, and leaves a larger group as typed", () => {
    const before = typed({ a: 60, b: 40, c: 5 });
    expect(typePercentage(before, ["a", "b"], "a", 70)).toEqual(typed({ a: 70, c: 5 }));
    expect(typePercentage(before, ["a", "b", "c"], "a", 70)).toEqual(typed({ a: 70, b: 40, c: 5 }));
    expect(before).toEqual(typed({ a: 60, b: 40, c: 5 }));
  });
});

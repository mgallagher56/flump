/** Split costs over many made-up groups. A fixed seed keeps the runs the same everywhere. */
import fc from "fast-check";
import { describe, it } from "vite-plus/test";
import { groupBalances, settleUp, splitCost } from "./split-costs.js";
import type { GroupCost } from "./split-costs.js";

const PARAMS = { seed: 20_261_222, numRuns: 300 } as const;
const pennies = (amount: number) => Math.round(amount * 100);
const sum = (values: Array<number>) => values.reduce((total, value) => total + value, 0);

const group = fc.integer({ min: 1, max: 9 }).chain((size) => {
  const ids = Array.from({ length: size }, (_, index) => `p${index}`);
  const cost = fc.record({
    costId: fc.uuid(),
    paidBy: fc.constantFrom(...ids),
    pennies: fc.integer({ min: 1, max: 5_000_000 }),
    people: fc.subarray(ids, { minLength: 1 }),
    shares: fc.array(fc.integer({ min: 1, max: 1000 }), { minLength: size, maxLength: size }),
    method: fc.constantFrom("equal" as const, "shares" as const),
  });
  const payment = fc.record({
    from: fc.constantFrom(...ids),
    to: fc.constantFrom(...ids),
    amount: fc.integer({ min: 1, max: 100_000 }).map((value) => value / 100),
  });
  return fc.record({
    ids: fc.constant(ids),
    costs: fc.array(cost, { maxLength: 12 }),
    payments: fc.array(payment, { maxLength: 5 }),
  });
});

type Group = typeof group extends fc.Arbitrary<infer T> ? T : never;

function savedCosts({ costs }: Group): Array<GroupCost> {
  return costs.map((cost) => {
    const amount = cost.pennies / 100;
    const people = cost.people.map((personId, index) => ({
      personId,
      shares: cost.shares[index] ?? 1,
    }));
    const result = splitCost({ costId: cost.costId, amount, method: cost.method, people });
    if (!result.ok) {
      throw new Error(result.problem.code);
    }
    return { paidBy: cost.paidBy, amount, parts: result.parts };
  });
}

describe("split costs, any group", () => {
  it("parts add up to the cost, and equal parts are within a penny of each other", () => {
    fc.assert(
      fc.property(group, (made) =>
        savedCosts(made).every((cost, index) => {
          const parts = cost.parts.map((part) => pennies(part.amount));
          const even = Math.max(...parts) - Math.min(...parts) <= 1;
          return (
            sum(parts) === pennies(cost.amount) && (made.costs[index]?.method !== "equal" || even)
          );
        }),
      ),
      PARAMS,
    );
  });

  it("balances add up to zero, and the settling list clears every one in fewer payments than people", () => {
    fc.assert(
      fc.property(group, (made) => {
        const costs = savedCosts(made);
        const balances = groupBalances(made.ids, costs, made.payments);
        const list = settleUp(balances);
        const after = groupBalances(made.ids, costs, [...made.payments, ...list]);
        return (
          sum(balances.map((row) => pennies(row.balance))) === 0 &&
          after.every((row) => row.balance === 0) &&
          list.length < made.ids.length &&
          list.every((payment) => payment.amount > 0 && payment.from !== payment.to)
        );
      }),
      PARAMS,
    );
  });
});

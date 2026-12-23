import { describe, expect, it } from "vite-plus/test";
import {
  AddSplitCostRequest,
  AddSplitPaymentRequest,
  CreateSplitGroupRequest,
  UpdateSplitGroupRequest,
  UpdateSplitPersonRequest,
} from "./split-costs.js";

const A = "3f0e0c5e-7a55-4c1b-9d8c-0a1b2c3d4e5f";
const B = "b8a7c6d5-1e2f-4a3b-8c4d-5e6f7a8b9c0d";

const cost = {
  id: A,
  what: "Dinner",
  amount: 10,
  paidBy: A,
  date: "2026-12-20",
  method: "exact",
  people: [{ personId: A, amount: 10 }],
};
const payment = { id: A, from: A, to: B, amount: 10, date: "2026-12-20" };

const withPart = (amount: number) =>
  AddSplitCostRequest.safeParse({ ...cost, people: [{ personId: A, amount }] }).success;

describe("split costs requests", () => {
  // Kept in numeric(12, 2): the smallest is a penny and the largest has ten digits before the point.
  it.each([0.01, 0.07, 1.15, 4.35, 19.99, 1_234_567.89, 9_999_999_999.99])("takes %s", (amount) => {
    expect(AddSplitPaymentRequest.safeParse({ ...payment, amount }).success).toBe(true);
    expect(AddSplitCostRequest.safeParse({ ...cost, amount }).success).toBe(true);
  });

  it.each([0, -1, 1e-9, 0.001, 0.015, 10.001, 10.0000000001, 9_999_999_999.995, 1e10])(
    "refuses %s, which cannot be stored as it is",
    (amount) => {
      const original = { amount, currency: "EUR", rate: null };
      expect(AddSplitPaymentRequest.safeParse({ ...payment, amount }).success).toBe(false);
      expect(AddSplitCostRequest.safeParse({ ...cost, amount }).success).toBe(false);
      expect(AddSplitCostRequest.safeParse({ ...cost, original }).success).toBe(false);
    },
  );

  it("takes a part of nothing, and refuses one that is not whole pennies", () => {
    expect([withPart(0), withPart(1e-9), withPart(0.015)]).toEqual([true, false, false]);
  });

  it("reads an id in capitals as the same id", () => {
    const up = A.toUpperCase();
    expect(
      AddSplitCostRequest.parse({
        ...cost,
        id: up,
        paidBy: up,
        people: [{ personId: up, amount: 10 }],
      }),
    ).toEqual(cost);
    expect(
      AddSplitPaymentRequest.parse({ ...payment, id: up, from: up, to: B.toUpperCase() }),
    ).toEqual(payment);
    expect(AddSplitPaymentRequest.safeParse({ ...payment, to: up }).success).toBe(false);
    const group = { id: A, name: "Lisbon", me: { id: A, name: "Sam" }, people: [] };
    expect(
      CreateSplitGroupRequest.parse({ ...group, id: up, me: { id: up, name: "Sam" } }),
    ).toEqual(group);
  });
});

describe("split group and person edits", () => {
  it("takes one field on its own", () => {
    expect(UpdateSplitGroupRequest.parse({ name: " Lisbon " })).toEqual({ name: "Lisbon" });
    expect(UpdateSplitGroupRequest.parse({ currency: "EUR" })).toEqual({ currency: "EUR" });
    expect(UpdateSplitPersonRequest.parse({ hasLeft: false })).toEqual({ hasLeft: false });
  });

  it("takes a name of 60 characters and no more", () => {
    expect(UpdateSplitGroupRequest.safeParse({ name: "a".repeat(60) }).success).toBe(true);
    expect(UpdateSplitGroupRequest.safeParse({ name: "a".repeat(61) }).success).toBe(false);
  });
});

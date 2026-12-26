import { describe, expect, it } from "vite-plus/test";
import { budgetDatesText } from "./budget.js";
import { PAYMENTS_CARD, paymentDayOptions } from "./budgetPayments.js";

describe("payment dates", () => {
  it("offers every day, and names the empty choice by whether one is set", () => {
    const unset = paymentDayOptions(null);
    expect(unset).toHaveLength(32);
    expect(unset[0]).toEqual({ value: "", label: "Add payment date" });
    expect(unset[22]).toEqual({ value: "22", label: "Comes out on the 22nd" });
    expect(paymentDayOptions(22)[0]?.label).toBe("No payment date");
  });

  it("says how many costs have no date", () => {
    const { description } = PAYMENTS_CARD;
    expect(description("2027-01", 0)).toBe("Costs with a payment date in January 2027.");
    expect(description("2027-01", 1)).toBe(
      "Costs with a payment date in January 2027. 1 other has no date yet.",
    );
    expect(description("2027-01", 4)).toBe(
      "Costs with a payment date in January 2027. 4 others have no date yet.",
    );
  });

  it("says the day among a line's dates until the line has ended", () => {
    const rent = { frequency: "monthly", paymentDay: 1, endMonth: "2027-08" };
    expect(budgetDatesText(rent, "2027-01")).toBe("Comes out on the 1st. Ends August 2027.");
    expect(budgetDatesText(rent, "2027-09")).not.toContain("Comes out");
    const boiler = {
      frequency: "annual",
      oneOff: true,
      startMonth: "2027-08",
      endMonth: "2027-08",
      paymentDay: 20,
    };
    expect(budgetDatesText(boiler, "2027-01")).toBe("Due August 2027. Comes out on the 20th.");
    expect(budgetDatesText(boiler, "2027-09")).toBe("Was due August 2027.");
  });
});

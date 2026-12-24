import { describe, expect, it } from "vite-plus/test";
import { selectHouseholdCheckInOffer } from "./household-check-in.js";

describe("selectHouseholdCheckInOffer (E34 C5)", () => {
  const current = { ref: "r1", name: "Joint current", type: "Current", balance: 2120 };
  const mortgage = { ref: "r2", name: "Our mortgage", type: "Mortgage", balance: 212_000 };
  const step = { accountId: "a1", isLiability: false };
  const joint = { ownership: "joint" };
  const household = {
    month: "2026-12",
    accounts: [current, mortgage],
    matches: [{ accountId: "A1", ref: "r1" }],
  };

  it("offers only shared accounts of the same kind, and the one the person matched", () => {
    expect(selectHouseholdCheckInOffer(step, joint, "2026-12", household)).toEqual({
      choices: [current],
      matched: current,
      balance: 2120,
    });
    // Nothing is guessed: a same-kind account that is not matched is only a choice.
    expect(
      selectHouseholdCheckInOffer(
        { accountId: "a2", isLiability: true },
        joint,
        "2026-12",
        household,
      ),
    ).toEqual({ choices: [mortgage], matched: null, balance: null });
  });

  it("offers nothing for an account that is not joint, with no household, or with nothing of its kind", () => {
    expect(
      selectHouseholdCheckInOffer(step, { ownership: "sole" }, "2026-12", household),
    ).toBeNull();
    expect(selectHouseholdCheckInOffer(step, undefined, "2026-12", household)).toBeNull();
    expect(selectHouseholdCheckInOffer(step, joint, "2026-12", null)).toBeNull();
    // An answer for another month, as either side of midnight on a month's last day.
    expect(selectHouseholdCheckInOffer(step, joint, "2027-01", household)).toBeNull();
    expect(
      selectHouseholdCheckInOffer(step, joint, "2026-12", {
        month: "2026-12",
        accounts: [mortgage],
        matches: [],
      }),
    ).toBeNull();
  });

  it("offers no balance when there is none this month, or the account is overdrawn", () => {
    for (const [balance, offered] of [
      [null, null],
      [undefined, null],
      [-200, null],
      [0, 0],
    ] as const) {
      const shared = { ...current, balance };
      expect(
        selectHouseholdCheckInOffer(step, joint, "2026-12", { ...household, accounts: [shared] }),
        String(balance),
      ).toEqual({ choices: [shared], matched: shared, balance: offered });
    }
  });

  it("a match to an account of another kind, or no longer shared, is no match", () => {
    for (const ref of ["r2", "gone"]) {
      expect(
        selectHouseholdCheckInOffer(step, joint, "2026-12", {
          ...household,
          matches: [{ accountId: "a1", ref }],
        })?.matched,
      ).toBeNull();
    }
  });
});

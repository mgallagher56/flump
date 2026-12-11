import { QueryClient } from "@tanstack/react-query";
import { OFFLINE_EDITS } from "../../copy/offline";
import { HIDE_AMOUNTS } from "../../copy/settings";
import type { QueuedEdit } from "../../data/outbox";
import { queryKeys } from "../../data/queryKeys";
import { changeName, changesToCheck, clashFields, shownValue } from "./useChangesToCheck";

const edit = (over: Partial<QueuedEdit>): QueuedEdit => ({
  id: "e1",
  kind: "budget.update",
  queuedAt: 0,
  target: "b1",
  body: {},
  ...over,
});

describe("shownValue", () => {
  it("shows money with pence, a share with its sign, a choice in its form's words, dates in en-GB and none", () => {
    expect(shownValue("amount", 40)).toBe("£40.00");
    // Numeric strings from older rows read the same as numbers.
    expect(shownValue("balance", "-1234.5")).toBe("-£1,234.50");
    expect(shownValue("interestRate", 4.5)).toBe("4.50%");
    expect(shownValue("isEssential", true)).toBe("Essential");
    expect(shownValue("isEssential", false)).toBe("Flexible");
    expect(shownValue("isIncome", true)).toBe("Money in");
    expect(shownValue("isCurrent", false)).toBe("Off");
    expect(shownValue("fixedRateEndDate", "2027-03-01")).toBe("1 Mar 2027");
    expect(shownValue("ownership", "joint")).toBe("Joint");
    expect(shownValue("frequency", "annual")).toBe("Yearly");
    expect(shownValue("notes", null)).toBe(OFFLINE_EDITS.none);
    expect(shownValue("name", "Gym")).toBe("Gym");
  });
});

describe("clashFields", () => {
  it("lists only the clashing fields, each with this phone's value and the saved one", () => {
    const fields = clashFields(
      edit({
        body: { amount: 40, name: "Gym" },
        check: { reason: "clash", theirs: { amount: 38 }, version: "v2" },
      }),
    );
    expect(fields).toEqual([{ label: "Amount", mine: "£40.00", theirs: "£38.00", money: true }]);
  });

  it("draws money as the mask while amounts are hidden, and other fields as they are", () => {
    const fields = clashFields(
      edit({
        body: { amount: 40, name: "Pool" },
        check: { reason: "clash", theirs: { amount: 38, name: "Swim" }, version: null },
      }),
      true,
    );
    expect(fields.map((f) => [f.mine, f.theirs])).toEqual([
      [HIDE_AMOUNTS.mask, HIDE_AMOUNTS.mask],
      ["Pool", "Swim"],
    ]);
  });

  it("is empty for any other check", () => {
    expect(clashFields(edit({ check: { reason: "gone" } }))).toEqual([]);
  });
});

describe("changeName", () => {
  it("prefers the changed name, then the row's, then a plain fallback per kind", () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(queryKeys.budgetEntries(), [{ id: "b1", name: "Gym" }]);
    expect(changeName(queryClient, edit({ body: { name: "Pool" } }))).toBe("Pool");
    expect(changeName(queryClient, edit({}))).toBe("Gym");
    expect(changeName(queryClient, edit({ target: "b9" }))).toBe(OFFLINE_EDITS.thisEntry);
    expect(changeName(queryClient, edit({ kind: "account.update", target: "a1" }))).toBe(
      OFFLINE_EDITS.thisAccount,
    );
  });
});

describe("changesToCheck", () => {
  it("skips edits that need nothing and gives each reason its message and choices", () => {
    const choose = jest.fn();
    const items = changesToCheck(
      [
        edit({ id: "plain" }),
        edit({ id: "c", check: { reason: "clash", theirs: { amount: 38 }, version: null } }),
        edit({ id: "m", kind: "budget.add", check: { reason: "maybeSaved" } }),
        edit({ id: "g", check: { reason: "gone" } }),
        edit({ id: "r", check: { reason: "refused", kind: "client" } }),
      ],
      () => "Gym",
      choose,
    );
    expect(items.map((item) => [item.id, item.message, item.actions.map((a) => a.label)])).toEqual([
      ["c", OFFLINE_EDITS.clash("Gym"), [OFFLINE_EDITS.keepMine, OFFLINE_EDITS.keepTheirs]],
      ["m", OFFLINE_EDITS.maybeSaved("Gym"), [OFFLINE_EDITS.alreadyThere, OFFLINE_EDITS.addAgain]],
      ["g", OFFLINE_EDITS.gone("Gym"), [OFFLINE_EDITS.discard]],
      ["r", OFFLINE_EDITS.refused("Gym"), [OFFLINE_EDITS.discard]],
    ]);
    // Each choice resolves its own edit the right way: "Keep this phone's" sends mine, "It is
    // there already" drops the add, "It is not there" sends it again.
    items[0]?.actions[0]?.onPress();
    items[1]?.actions[0]?.onPress();
    items[1]?.actions[1]?.onPress();
    items[2]?.actions[0]?.onPress();
    expect(choose.mock.calls).toEqual([
      ["c", "mine"],
      ["m", "theirs"],
      ["m", "mine"],
      ["g", "theirs"],
    ]);
  });
});

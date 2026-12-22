import { describe, expect, it } from "vite-plus/test";
import { accountLinkState, accountWayBack } from "./accountWayBack";

const ACCOUNTS = { to: "/app/accounts", label: "Back to accounts" };

describe("accountWayBack", () => {
  it("leads back to the list the account was opened from", () => {
    expect(accountWayBack(accountLinkState("savings"))).toEqual({
      to: "/app/savings",
      label: "Back to savings",
    });
    expect(accountWayBack(accountLinkState("debt")).to).toBe("/app/debt");
    expect(accountWayBack(accountLinkState("pension")).to).toBe("/app/pension");
  });

  it("leads to Accounts when it was opened there, by its address or with state it cannot read", () => {
    expect(accountWayBack(accountLinkState(undefined))).toEqual(ACCOUNTS);
    expect(accountWayBack(null)).toEqual(ACCOUNTS);
    expect(accountWayBack({ accountListPage: "https://elsewhere.example" })).toEqual(ACCOUNTS);
    expect(accountWayBack({ accountListPage: "toString" })).toEqual(ACCOUNTS);
  });
});

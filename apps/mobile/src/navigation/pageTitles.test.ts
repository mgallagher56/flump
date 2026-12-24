import { ACCOUNTS } from "@flump/copy/accounts";
import { CALCULATORS } from "@flump/copy/calculators";
import { HOME } from "@flump/copy/home";
import { MONEY_HELP_TITLE } from "@flump/copy/moneyHelpTitle";
import { MORTGAGE } from "@flump/copy/mortgage";
import { PAY } from "@flump/copy/pay";
import { pageTitleFor } from "./pageTitles";

describe("pageTitleFor", () => {
  it("gives web's own title where it differs from the short name", () => {
    expect(pageTitleFor("home")).toBe(HOME.title);
    expect(pageTitleFor("accounts")).toBe(ACCOUNTS.pageTitle);
    expect(pageTitleFor("mortgage")).toBe(MORTGAGE.title);
    expect(pageTitleFor("tools")).toBe(CALCULATORS.title);
    expect(pageTitleFor("learn")).toBe("Money guides");
    expect(pageTitleFor("moneyHelp")).toBe(MONEY_HELP_TITLE);
    // The phone's own Imports row, which web's drawer does not have.
    expect(pageTitleFor("imports")).toBe("Imports");
  });

  it("names Pay the same by its page key and by its tab key", () => {
    expect(pageTitleFor("takeHome")).toBe(PAY.title);
    expect(pageTitleFor("taxAndPay")).toBe(PAY.title);
  });

  it("falls back to the More list's label, and to undefined for a key that is no page", () => {
    expect(pageTitleFor("debt")).toBe("Cards and loans");
    expect(pageTitleFor("tax")).toBe("Self Assessment");
    expect(pageTitleFor("connectAi")).toBe("Connect AI");
    expect(pageTitleFor("nowhere")).toBeUndefined();
  });
});

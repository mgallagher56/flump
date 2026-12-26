import { ACCOUNT_EXPORT_SECTIONS } from "@flump/api-contract";
import { describe, expect, it } from "vite-plus/test";
import { USER_DATA_REGISTRY } from "../../product/user-data-registry";

// "Download your data" is offered on the terms screen only when a "data"
// section has a row. Each table says which kind it is, so a new
// section does not compile until it is classified.
describe("what each export section holds", () => {
  it("classifies every registry section and every export section, and nothing else", () => {
    expect(USER_DATA_REGISTRY.map((t) => t.key).sort()).toEqual(
      Object.keys(ACCOUNT_EXPORT_SECTIONS).sort(),
    );
  });

  it("names the bookkeeping sections in one place", () => {
    const bookkeeping = USER_DATA_REGISTRY.filter((t) => t.export.holds === "bookkeeping")
      .map((t) => t.key)
      .sort();
    expect(bookkeeping).toEqual([
      "aiDataAccess",
      "askUsage",
      "auditEvents",
      "bankOAuthStates",
      "billingCustomer",
      "checkInReminderConsent",
      "checkInReminderSends",
      "consents",
      "entitlementGrants",
      "idempotencyKeys",
      "legalNotices",
      "mcpSignInApprovals",
      "newsEmails",
      "plusEmails",
      "receiptReads",
      "signUpAdvert",
      "termsAcceptances",
    ]);
  });
});

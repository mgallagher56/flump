import { describe, expect, it } from "vite-plus/test";
import { HealthController } from "../../src/health/health.controller";
import { McpController } from "../../src/modules/agent/mcp.controller";
import { PlusSharingController } from "../../src/modules/billing/plus-sharing.controller";
import { BudgetController } from "../../src/modules/budget/budget.controller";
import { BusinessPeopleController } from "../../src/modules/business/business-people.controller";
import { FinanceController } from "../../src/modules/finance/finance.controller";
import { HouseholdController } from "../../src/modules/household/household.controller";
import { AccountDataController } from "../../src/modules/privacy/account-data.controller";
import { UserProfileController } from "../../src/modules/profile/user-profile.controller";
import { TaxController } from "../../src/modules/tax/tax.controller";
import { ViewAccessController } from "../../src/modules/view-access/view-access.controller";
import { ViewedAccessController } from "../../src/modules/view-access/viewed-access.controller";
import {
  ADDRESS_KEYED_RATE_LIMIT_CLASSES,
  RATE_LIMIT_CLASS,
  RATE_LIMIT_SKIP,
} from "../../src/security/rate-limit.decorator";
import { must } from "../../src/testing/must";

const classOf = (proto: object, method: string) =>
  Reflect.getMetadata(RATE_LIMIT_CLASS, must((proto as Record<string, object>)[method], method));

describe("rate limit classes on real controllers", () => {
  it("marks credential, destructive, token mint and bank routes", () => {
    expect(classOf(UserProfileController.prototype, "sendPasswordReset")).toBe("credential");
    expect(classOf(UserProfileController.prototype, "startEmailChange")).toBe("emailChangeStart");
    expect(classOf(UserProfileController.prototype, "confirmEmailChange")).toBe(
      "emailChangeConfirm",
    );
    expect(classOf(UserProfileController.prototype, "resetFinancialData")).toBe("destructive");
    expect(classOf(AccountDataController.prototype, "deleteUser")).toBe("destructive");
    expect(classOf(AccountDataController.prototype, "exportData")).toBe("dataExport");
    expect(classOf(AccountDataController.prototype, "exportSummary")).toBe("dataExportSummary");
    expect(classOf(McpController.prototype, "createToken")).toBe("tokenMint");
    expect(classOf(FinanceController.prototype, "deleteAccount")).toBe("destructive");
    expect(classOf(FinanceController.prototype, "connectBank")).toBe("bank");
    expect(classOf(FinanceController.prototype, "refreshBankConnection")).toBe("bank");
    expect(classOf(FinanceController.prototype, "deleteBankConnection")).toBe("destructive");
  });

  it("tightens revoke, delete and bulk routes", () => {
    expect(classOf(McpController.prototype, "revokeToken")).toBe("destructive");
    expect(classOf(TaxController.prototype, "deleteTaxRecord")).toBe("destructive");
    expect(classOf(TaxController.prototype, "createBulkTaxRecords")).toBe("bulkWrite");
    expect(classOf(BudgetController.prototype, "deleteBudgetEntry")).toBe("destructive");
  });

  it("puts household invitation links in their own strict classes (E34 C3)", () => {
    expect(classOf(HouseholdController.prototype, "previewInvitation")).toBe(
      "householdInviteAccept",
    );
    expect(classOf(HouseholdController.prototype, "acceptInvitation")).toBe(
      "householdInviteAccept",
    );
    expect(classOf(HouseholdController.prototype, "createInvitation")).toBe(
      "householdInviteCreate",
    );
    // Accepting and previewing are counted per address as well as per person, so one address
    // cannot try links across many accounts.
    expect(ADDRESS_KEYED_RATE_LIMIT_CLASSES.has("householdInviteAccept")).toBe(true);
  });

  it("puts links to a Flump Plus plan for two in their own strict classes", () => {
    expect(classOf(PlusSharingController.prototype, "previewInvitation")).toBe("plusInviteAccept");
    expect(classOf(PlusSharingController.prototype, "acceptInvitation")).toBe("plusInviteAccept");
    expect(classOf(PlusSharingController.prototype, "createInvitation")).toBe("plusInviteCreate");
  });

  it("puts giving view-only access and opening its link in their own strict classes", () => {
    expect(classOf(ViewAccessController.prototype, "give")).toBe("viewAccessGive");
    expect(classOf(ViewedAccessController.prototype, "open")).toBe("viewAccessOpen");
  });

  it("puts links to a business in their own strict classes", () => {
    const people = BusinessPeopleController.prototype;
    expect(classOf(people, "previewInvitation")).toBe("businessInviteAccept");
    expect(classOf(people, "acceptInvitation")).toBe("businessInviteAccept");
    expect(classOf(people, "createInvitation")).toBe("businessInviteCreate");
    for (const method of ["removePerson", "handOver", "close"]) {
      expect(classOf(people, method)).toBe("destructive");
    }
  });

  it("puts receipt downloads in the tighter receiptRead class", () => {
    expect(classOf(TaxController.prototype, "getReceipt")).toBe("receiptRead");
  });

  it("puts account email lookups in the tighter accountEmail class", () => {
    expect(classOf(UserProfileController.prototype, "getUserEmail")).toBe("accountEmail");
  });

  it("exempts the health controller", () => {
    expect(Reflect.getMetadata(RATE_LIMIT_SKIP, HealthController)).toBe(true);
  });
});

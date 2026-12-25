// @vitest-environment node
import { PREVIEW_ROWS } from "@flump/finance-engine/imports-fixtures";
import { describe, expect, it } from "vite-plus/test";
import {
  CHANGES_UNDO_CONFIRM,
  changeReason,
  changesDescription,
  changesExpiryLine,
  changesUndoneSentence,
  conflictNotice,
  refusedCommitNotice,
  requiresChangeLine,
  requiresNote,
  usedByNote,
  deleteDialogAccountsLine,
  deleteDialogLead,
  deleteDialogTitle,
  duplicateNote,
  emptyValueLabel,
  expiryLine,
  fieldLabel,
  kindLabel,
  replaceLabel,
  reviewFieldLabel,
  reviewValueLabel,
  reviewDescription,
  undoneSentence,
} from "./importCopy";

describe("importCopy", () => {
  it("describes the batch factually", () => {
    expect(reviewDescription(6, 2, { from: "2026-08", to: "2026-10" })).toBe(
      "6 monthly balances for 2 accounts, August 2026 to October 2026. Nothing is saved until you confirm.",
    );
    expect(reviewDescription(1, 1, { from: "2026-08", to: "2026-08" })).toBe(
      "1 monthly balance for 1 account, August 2026. Nothing is saved until you confirm.",
    );
    expect(expiryLine(1)).toBe("This import expires in 1 day.");
    expect(expiryLine(0)).toBe("This import expires today.");
  });

  it("names where a replaced value came from", () => {
    const manual = PREVIEW_ROWS[1];
    if (!manual) {
      throw new Error("fixture");
    }
    expect(replaceLabel(manual, "£4,300.00")).toBe("Replace the value you entered (£4,300.00)");
    expect(replaceLabel({ ...manual, priorSource: "connected" }, "£1.00")).toBe(
      "Replace the value from your bank (£1.00)",
    );
    expect(replaceLabel({ ...manual, prior: null }, null)).toBe(
      "Record this value instead of this month's bank balance",
    );
  });

  it("summarises the plan and the outcome", () => {
    expect(undoneSentence({ restored: 1, removed: 2, kept: 1 })).toBe(
      "Import undone: 1 restored, 2 removed, 1 left as they are now.",
    );
  });
});

const tax = (field: string, value: unknown) => reviewValueLabel("tax_record", field, value);
const budget = (field: string, value: unknown) => reviewValueLabel("budget_entry", field, value);
const accountReason = (
  kind: string,
  code: "locked" | "retyped_in_set" | "account_not_countable" | "target_not_found",
) => changeReason({ status: "conflict", code, kind });

describe("change set copy", () => {
  it("heads each kind's section and names its fields as the forms do", () => {
    expect(kindLabel("work_log")).toBe("Work log");
    expect(kindLabel("tax_record")).toBe("Self Assessment records");
    expect(kindLabel("budget_entry")).toBe("Budget");
    expect(kindLabel("invoice")).toBe("Invoices");
    expect(kindLabel("invoicing_settings")).toBe("Invoicing settings");
    expect(kindLabel("account")).toBe("Accounts");
    expect(kindLabel("transaction")).toBe("Other records");
    expect(
      ["name", "source", "frequency", "endDate", "isEssential", "sharePercent", "linkKind"].map(
        fieldLabel,
      ),
    ).toEqual([
      "Name",
      "Income source",
      "How often",
      "End date",
      "Essential spending",
      "Your share (%)",
      "Linked to",
    ]);
  });

  it("names draft invoice and invoicing settings fields as their forms do", () => {
    expect(
      [
        "clientName",
        "clientEmail",
        "clientAddress",
        "issueDate",
        "dueDate",
        "vatRatePct",
        "workLogEntries",
        "lineCount",
        "subtotal",
        "vatAmount",
        "total",
      ].map(fieldLabel),
    ).toEqual([
      "Client name",
      "Client email",
      "Client address",
      "Issue date",
      "Due date",
      "VAT rate (%)",
      "Work log entries",
      "Number of entries",
      "Subtotal",
      "VAT",
      "Total",
    ]);
    expect(
      [
        "defaultHourlyRate",
        "businessName",
        "businessEmail",
        "businessAddress",
        "vatNumber",
        "invoicePrefix",
        "nextInvoiceSequence",
        "defaultPaymentTermsDays",
      ].map(fieldLabel),
    ).toEqual([
      "Default hourly rate",
      "Business name",
      "Business email",
      "Business address",
      "VAT number",
      "Invoice prefix",
      "Next invoice number",
      "Default payment terms (days)",
    ]);
  });

  it("names each kind's stored choices with the form's own labels", () => {
    expect(tax("source", "self-employed")).toBe("Self-employed");
    expect(tax("type", "expense")).toBe("Expense");
    expect(tax("frequency", "one-off")).toBe("One-off");
    expect(tax("frequency", "annual")).toBe("Yearly");
    expect(tax("category", "office_costs")).toBe("Office, phone and internet");
    expect(budget("category", "housing")).toBe("Housing");
    expect(budget("frequency", "weekly")).toBe("Weekly");
    expect(budget("ownership", "joint")).toBe("Joint");
    expect(budget("ownership", "sole")).toBe("Sole (yours only)");
    expect(budget("linkKind", "take_home")).toBe("Your take-home pay");
    expect(budget("linkKind", "housing")).toBe("Your housing details");
  });

  it("leaves values that are not choices to the review's own formatting", () => {
    expect(reviewValueLabel("tax_record", "name", "self-employed")).toBeUndefined();
    expect(reviewValueLabel("budget_entry", "sharePercent", 30)).toBeUndefined();
    expect(reviewValueLabel("budget_entry", "linkKind", null)).toBeUndefined();
    expect(reviewValueLabel("work_log", "source", "self-employed")).toBeUndefined();
    expect(reviewValueLabel("tax_record", "frequency", "fortnightly")).toBeUndefined();
  });

  it("says what each kind compares to flag a possible duplicate", () => {
    expect(duplicateNote("work_log")).toBe(
      "An entry with the same date, hours, rate and description is already in Flump. This one is not ticked, so it is skipped unless you tick it.",
    );
    expect(duplicateNote("tax_record")).toContain("same date, type, category, amount and name");
    expect(duplicateNote("budget_entry")).toContain("same name in the same category");
    expect(duplicateNote("invoice")).toBe(
      "An invoice for the same client with the same issue date is already in Flump. This one is not ticked, so it is skipped unless you tick it.",
    );
    expect(duplicateNote("account")).toBe(
      "A matching record is already in Flump. This one is not ticked, so it is skipped unless you tick it.",
    );
  });

  it("titles the delete warning by count and kind", () => {
    expect(deleteDialogTitle(3, ["work_log"])).toBe("Delete 3 work log entries?");
    expect(deleteDialogTitle(1, ["work_log"])).toBe("Delete 1 work log entry?");
    expect(deleteDialogTitle(2, ["work_log", "tax_record"])).toBe("Delete 2 records?");
    expect(deleteDialogTitle(1, ["tax_record"])).toBe("Delete 1 Self Assessment record?");
    expect(deleteDialogTitle(2, ["tax_record"])).toBe("Delete 2 Self Assessment records?");
    expect(deleteDialogTitle(1, ["budget_entry"])).toBe("Delete 1 budget entry?");
    expect(deleteDialogTitle(3, ["budget_entry"])).toBe("Delete 3 budget entries?");
    expect(deleteDialogTitle(1, ["invoice"])).toBe("Delete 1 draft invoice?");
    expect(deleteDialogTitle(2, ["invoice"])).toBe("Delete 2 draft invoices?");
    expect(deleteDialogLead(1)).toBe("This deletes this entry from Flump:");
    expect(deleteDialogLead(2)).toBe("This deletes these entries from Flump:");
  });

  it("explains why a change cannot be saved", () => {
    expect(changeReason({ status: "conflict", code: "stale_target" })).toContain(
      "changed since the change was prepared",
    );
    expect(changeReason({ status: "blocked", code: "locked" })).toContain("on an invoice");
    expect(changeReason({ status: "blocked", code: "locked", kind: "work_log" })).toContain(
      "on an invoice",
    );
    expect(changeReason({ status: "blocked", code: "locked", kind: "invoice" })).toBe(
      "This invoice is no longer a draft, so it cannot be changed here.",
    );
    expect(changeReason({ status: "conflict" })).toBe("This change cannot be saved.");
    expect(changeReason({ status: "blocked", code: "has_receipt" })).toBe(
      "This record has a receipt attached, so it cannot be deleted here.",
    );
  });

  it("tells an entry taken by another invoice apart from an invoice no longer a draft", () => {
    expect(changeReason({ status: "conflict", code: "entry_linked", kind: "invoice" })).toBe(
      "A work log entry on this invoice is now on another invoice, so this change cannot be saved.",
    );
    expect(changeReason({ status: "conflict", code: "entry_linked", kind: "invoice" })).not.toBe(
      changeReason({ status: "blocked", code: "locked", kind: "invoice" }),
    );
    expect(changeReason({ status: "conflict", code: "locked", kind: "invoicing_settings" })).toBe(
      "These invoice number settings would give a number an invoice already has.",
    );
  });

  it("names account, balance and savings goal fields and choices as their forms do", () => {
    expect(reviewFieldLabel("account", "type")).toBe("Account type");
    expect(reviewFieldLabel("tax_record", "type")).toBe("Type");
    // The profile's hourly rate is pay before tax; a work log entry's is the rate billed.
    expect(reviewFieldLabel("profile_finance", "hourlyRate")).toBe("Hourly rate before tax");
    expect(reviewFieldLabel("work_log", "hourlyRate")).toBe("Hourly rate");
    expect(reviewFieldLabel("balance", "value")).toBe("Month-end balance");
    expect(reviewFieldLabel("balance", "bankBalance")).toBe("Month-end balance (from your bank)");
    expect(
      ["interestRate", "studentLoanPlan", "historyMonths", "goalCount", "targetDate"].map((n) =>
        fieldLabel(n),
      ),
    ).toEqual([
      "Interest rate (%)",
      "Repayment plan",
      "Months of balance history",
      "Savings goals",
      "Target date",
    ]);
    expect(reviewValueLabel("account", "studentLoanPlan", "PLAN_4")).toBe("Plan 4 (Scotland)");
    expect(reviewValueLabel("account", "repaymentType", "interest-only")).toBe("Interest only");
    expect(reviewValueLabel("account", "accountSubtype", "cash_isa")).toBe("Cash ISA");
    expect(reviewValueLabel("account", "ownership", "sole")).toBe("Sole (yours only)");
    // The account type as the account form and list name it, not the stored value.
    expect(reviewValueLabel("account", "type", "Credit Card")).toBe("Credit card");
    expect(reviewValueLabel("account", "type", "Saving")).toBe("Savings");
    expect(changesDescription(2, ["balance"])).toBe(
      "2 changes prepared for your balance history. Nothing is saved until you confirm.",
    );
    expect(deleteDialogTitle(1, ["account"])).toBe("Delete 1 account?");
    expect(deleteDialogAccountsLine(1)).toBe(
      "Deleting an account also deletes its balance history and savings goals. Undo brings them back.",
    );
  });

  it("says plainly why an account, balance or goal change cannot be saved", () => {
    expect(changeReason({ status: "blocked", code: "bank_connected", kind: "account" })).toBe(
      "This account is connected to your bank, so it cannot be deleted here.",
    );
    // An edit of what the bank sets (its type) is a conflict, not a blocked delete.
    expect(changeReason({ status: "conflict", code: "bank_connected", kind: "account" })).toBe(
      "This account is connected to your bank, so its name and type cannot be changed here and it cannot be closed.",
    );
    expect(changeReason({ status: "blocked", code: "bank_connected", kind: "balance" })).toBe(
      "This account is connected to your bank, so its balances cannot be deleted here.",
    );
    expect(changeReason({ status: "conflict", code: "bank_month_locked", kind: "balance" })).toBe(
      "The balance for that month comes from your bank, so it cannot be changed here.",
    );
    expect(changeReason({ status: "blocked", code: "has_mortgage", kind: "account" })).toBe(
      "A mortgage is linked to this property. Delete the mortgage first.",
    );
    expect(changeReason({ status: "conflict", code: "home_pair_type" })).toContain(
      "keeps its account type",
    );
    expect(changeReason({ status: "blocked", code: "too_large_to_undo", kind: "account" })).toBe(
      "This account has too many balances or linked records for a delete to be undone, so it cannot be deleted here.",
    );
    expect(changeReason({ status: "conflict", code: "retyped_in_set", kind: "savings_goal" })).toBe(
      "Another change in this list makes this account a type that takes no savings goals.",
    );
    expect(
      changeReason({ status: "conflict", code: "account_not_countable", kind: "retirement_plan" }),
    ).toBe(
      "This change leaves out an account that never counts towards retirement, so it cannot be saved.",
    );
    expect(changeReason({ status: "conflict", code: "month_recorded" })).toBe(
      "This month already has a balance. Edit that balance instead.",
    );
    expect(changeReason({ status: "conflict", code: "deleted_in_set" })).toContain(
      "deletes, closes or reopens the account",
    );
    expect(accountReason("budget_entry", "locked")).toContain("already uses this account");
    expect(accountReason("budget_entry", "retyped_in_set")).toContain("an account this entry uses");
    expect(accountReason("profile_finance", "retyped_in_set")).toContain("a tax pot account");
    expect(accountReason("profile_finance", "account_not_countable")).toContain("cannot be one");
    expect(accountReason("profile_finance", "target_not_found")).toContain("goal or debt");
    expect(accountReason("tax_record", "retyped_in_set")).toContain("an account this record uses");
    expect(
      changeReason({ status: "conflict", code: "invalid_fields", kind: "profile_finance" }),
    ).toContain("does not fit your past pay");
    expect(accountReason("tax_record", "account_not_countable")).toContain(
      "deleted or does not fit it",
    );
    expect(reviewFieldLabel("tax_record", "accountId")).toBe("Linked account");
    expect(accountReason("budget_entry", "account_not_countable")).toContain(
      "closed, deleted or of another type",
    );
    expect(changeReason({ status: "conflict", code: "locked", kind: "savings_goal" })).toContain(
      "as many savings goals",
    );
    expect(duplicateNote("savings_goal")).toContain("same target amount and date");
  });

  it("describes the outcome of a commit, a refused commit and an undo", () => {
    expect(conflictNotice(1)).toContain("1 entry has changed");
    expect(conflictNotice(2)).toContain("2 entries have changed");
    // Undo keeps business details changed since, one by one, and puts the others back.
    expect(CHANGES_UNDO_CONFIRM).toContain(
      "For business details, each detail you have changed since stays and the others go back.",
    );
  });

  it("says when a refused commit unticked drafts that need a change not ticked", () => {
    expect(refusedCommitNotice(0, ["invoice"])).toBe(
      "Nothing was saved. A draft invoice could not be saved without the work log change it uses, so it is no longer ticked. Tick it again to save both.",
    );
    expect(refusedCommitNotice(2, ["invoice", "invoice"])).toBe(
      `${conflictNotice(2)} 2 draft invoices could not be saved without the work log changes they use, so they are no longer ticked. Tick them again to save them with those changes.`,
    );
    expect(refusedCommitNotice(1, [])).toBe(conflictNotice(1));
    expect(requiresChangeLine(1, ["budget_entry"])).toBe(
      "A change could not be saved without another change it uses, so it is no longer ticked. Tick it again to save both.",
    );
    expect(requiresChangeLine(3, ["invoice", "budget_entry"])).toContain("3 changes could not");
    expect(usedByNote(["invoice"])).toBe(
      "A draft invoice in this list uses this change, so unticking it also unticks the draft.",
    );
    expect(usedByNote(["budget_entry"])).toBe(
      "Another change in this list uses this change, so unticking it also unticks that change.",
    );
    expect(changesUndoneSentence({ restored: 3, removed: 1, kept: 0 })).toBe(
      "Changes undone: 3 restored, 1 deleted.",
    );
    expect(changesUndoneSentence({ restored: 1, removed: 0, kept: 2 })).toBe(
      "Changes undone: 1 restored, 0 deleted, 2 left as they are now.",
    );
    expect(changesDescription(7, ["work_log"])).toBe(
      "7 changes prepared for your work log. Nothing is saved until you confirm.",
    );
    expect(changesDescription(2, ["tax_record"])).toBe(
      "2 changes prepared for your Self Assessment records. Nothing is saved until you confirm.",
    );
    expect(changesDescription(1, ["budget_entry"])).toBe(
      "1 change prepared for your budget. Nothing is saved until you confirm.",
    );
    expect(changesDescription(2, ["invoice"])).toBe(
      "2 changes prepared for your invoices. Nothing is saved until you confirm.",
    );
    expect(changesDescription(1, ["invoicing_settings"])).toBe(
      "1 change prepared for your invoicing settings. Nothing is saved until you confirm.",
    );
    expect(changesDescription(3, ["work_log", "budget_entry"])).toBe(
      "3 changes prepared for your records. Nothing is saved until you confirm.",
    );
    expect(changesExpiryLine(0)).toBe("These changes expire today.");
    expect(changesExpiryLine(1)).toBe("These changes expire in 1 day.");
  });
});

/** The review's label for a stored profile choice. */
const profile = (field: string, value: unknown) =>
  reviewValueLabel("profile_finance", field, value);

describe("retirement plan and profile change copy", () => {
  it("heads the two kinds and names their fields as the plan form and Settings do", () => {
    expect(kindLabel("retirement_plan")).toBe("Retirement plan");
    expect(kindLabel("profile_finance")).toBe("Your details");
    expect(
      ["planToAge", "statePensionAnnualForecastGbp", "growthMiddle", "inflationRate"].map(
        fieldLabel,
      ),
    ).toEqual([
      "How long should your money last?",
      "State Pension forecast (pounds a year)",
      "Middle case growth (% a year)",
      "Inflation (% a year)",
    ]);
    expect(
      ["annualSalary", "taxRegion", "studentLoanPlans", "isSalarySacrificeEmployerNi"].map(
        fieldLabel,
      ),
    ).toEqual([
      "Yearly salary before tax",
      "Where do you pay tax?",
      "Student loan plan",
      "Employer adds its National Insurance",
    ]);
  });

  it("names stored choices as Settings names them", () => {
    expect(profile("employmentType", "self-employed")).toBe("Self-employed");
    expect(profile("taxRegion", "NORTHERN_IRELAND")).toBe("Northern Ireland");
    expect(profile("studentLoanPlans", "PLAN_4,POSTGRAD")).toBe(
      "Plan 4 (Scotland), Postgraduate loan",
    );
    expect(profile("studentLoanPlans", "NONE")).toBe("None");
    // A code this release does not know falls back to the plain value.
    expect(profile("studentLoanPlans", "PLAN_1,PLAN_9")).toBeUndefined();
    expect(reviewValueLabel("retirement_plan", "targetFrom", "budget")).toBe("From budget lines");
    expect(reviewValueLabel("retirement_plan", "targetFrom", "typed")).toBe("Typed figure");
  });

  it("names the newly editable housing, income and plan fields as the app's forms do", () => {
    expect(
      [
        "housingStatus",
        "monthlyOtherOutgoings",
        "propertyOwnershipShare",
        "rentalIncomeMonthly",
        "targetStoppingLines",
        "excludedAccounts",
      ].map(fieldLabel),
    ).toEqual([
      "Your housing",
      "Other monthly spending (bills, food, travel, subscriptions)",
      "Your share of the property (%)",
      "Rental income each month",
      "Budget lines that stop in retirement",
      "Accounts that do not count towards retirement",
    ]);
    expect(profile("housingStatus", "own_outright")).toBe("Own with no mortgage");
    expect(profile("housingStatus", "living_with_family")).toBe("Living with family or friends");
    expect(profile("housingStatus", "houseboat")).toBeUndefined();
  });

  it("says None for an empty list on the plan, and Not set elsewhere", () => {
    expect(emptyValueLabel("retirement_plan", "excludedAccounts")).toBe("None");
    expect(emptyValueLabel("profile_finance", "goalOrder")).toBe("None");
    expect(emptyValueLabel("retirement_plan", "spendingSteps")).toBe("None");
    expect(emptyValueLabel("retirement_plan", "finalSalaryPensions")).toBe("None");
    expect(emptyValueLabel("retirement_plan", "targetStoppingLines")).toBe("None");
    expect(emptyValueLabel("retirement_plan", "targetChangingLines")).toBe("None");
    expect(fieldLabel("targetChangingLines")).toBe(
      "Budget lines with their own amount in retirement",
    );
    expect(emptyValueLabel("retirement_plan", "retirementAge")).toBe("Not set");
    expect(emptyValueLabel("profile_finance", "monthlyHousingCost")).toBe("Not set");
  });

  it("says which record moved on when a plan or profile edit is stale", () => {
    expect(
      changeReason({ code: "stale_target", status: "conflict", kind: "retirement_plan" }),
    ).toBe(
      "Your retirement plan has changed since the change was prepared, so this change cannot be saved.",
    );
    expect(
      changeReason({ code: "stale_target", status: "conflict", kind: "profile_finance" }),
    ).toBe(
      "Your details have changed since the change was prepared, so this change cannot be saved.",
    );
    expect(changesDescription(1, ["profile_finance"])).toContain("your details");
  });
  it("names logged hours and paid-off-by months as the Pay and Debt pages do", () => {
    expect(kindLabel("pay_hours_entry")).toBe("Hours you worked");
    expect(kindLabel("debt_payoff_goal")).toBe("Paid-off-by months");
    expect(reviewFieldLabel("pay_hours_entry", "periodStart")).toBe("First day");
    expect(reviewFieldLabel("pay_hours_entry", "periodEnd")).toBe("Last day");
    expect(reviewFieldLabel("pay_hours_entry", "hours")).toBe("Hours worked");
    expect(reviewFieldLabel("debt_payoff_goal", "targetDate")).toBe("Paid off by");
    // A savings goal's date keeps its own label.
    expect(reviewFieldLabel("savings_goal", "targetDate")).toBe("Target date");
    expect(changeReason({ status: "conflict", code: "locked", kind: "pay_hours_entry" })).toBe(
      "These dates overlap hours already in your hours log.",
    );
    expect(
      changeReason({ status: "conflict", code: "locked", kind: "debt_payoff_goal" }),
    ).toContain("already has a paid-off-by month");
    expect(
      changeReason({ status: "conflict", code: "retyped_in_set", kind: "debt_payoff_goal" }),
    ).toBe(
      "Another change in this list makes this account a type that takes no paid-off-by month.",
    );
    expect(duplicateNote("pay_hours_entry")).toContain("same dates");
    expect(duplicateNote("debt_payoff_goal")).toContain("same paid-off-by month");
    expect(changesDescription(2, ["pay_hours_entry"])).toContain("your hours log");
    expect(changesDescription(1, ["debt_payoff_goal"])).toContain("your debts");
  });
});

describe("business change copy", () => {
  it("heads the two kinds and names what a payment holds", () => {
    expect(kindLabel("business_cost")).toBe("Business costs");
    expect(kindLabel("business_payment")).toBe("Business payments");
    expect(reviewFieldLabel("business_payment", "paidOn")).toBe("Date paid");
    expect(reviewFieldLabel("business_payment", "paidBy")).toBe("Paid by");
    expect(reviewValueLabel("business_payment", "paidBy", "owner")).toBe("You");
    expect(reviewValueLabel("business_payment", "paidBy", "business")).toBe("The business");
    expect(reviewValueLabel("business_payment", "paidBy", "other_person")).toBe("Somebody else");
    expect(reviewValueLabel("business_cost", "frequency", "yearly")).toBe("Every year");
    // A joint account's share keeps its own label.
    expect(reviewFieldLabel("business_cost", "sharePercent")).toBe("Share for the business (%)");
    expect(changesDescription(2, ["business_cost"])).toBe(
      "2 changes prepared for your business. Nothing is saved until you confirm.",
    );
  });

  it("explains why a business change cannot be saved", () => {
    expect(changeReason({ status: "conflict", kind: "business_cost", code: "locked" })).toContain(
      "as many costs as it can hold",
    );
    expect(
      changeReason({ status: "conflict", kind: "business_payment", code: "locked" }),
    ).toContain("as many payments as it can hold");
    expect(
      changeReason({ status: "conflict", kind: "business_payment", code: "deleted_in_set" }),
    ).toContain("deletes the cost");
    expect(duplicateNote("business_cost")).toContain("same name");
    expect(duplicateNote("business_payment")).toContain("same date, amount and name");
  });
});

describe("check-in change copy", () => {
  it("ties the check-in to its balances and says why it cannot be saved", () => {
    expect(kindLabel("check_in")).toBe("Check-in");
    expect(requiresNote("check_in")).toBe(
      "Your check-in needs the balances in this list, so it is finished only when they are saved too.",
    );
    expect(usedByNote(["check_in"])).toBe(
      "Your check-in needs this balance, so unticking it also unticks the check-in.",
    );
    expect(changeReason({ status: "conflict", kind: "check_in", code: "no_change" })).toBe(
      "This month's check-in is already finished.",
    );
    expect(
      changeReason({ status: "conflict", kind: "check_in", code: "separate_change" }),
    ).toContain("Save the accounts in this list first");
    expect(changeReason({ status: "conflict", kind: "check_in", code: "balances_missing" })).toBe(
      "One of your accounts has no balance for this month yet. Add it in Flump, or ask your AI app to add it.",
    );
  });
});

// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import {
  ACCOUNT_FORM_TYPES,
  ACCOUNT_SUBTYPE_LABEL,
  accountBalanceShown,
  accountBalanceStored,
  accountFieldSet,
  accountFieldsFromValues,
  accountFormFromSaved,
  accountFormNeedsPlan,
  accountFormSections,
  accountFormToSend,
  accountFormTypeOptions,
  accountFormValues,
  accountKindOptions,
  accountRequestFrom,
  changedFields,
  heldBeforeKind,
  mortgageLinkChoices,
  newAccountForm,
  propertyPrefillFor,
  resolveSharePercent,
  STUDENT_LOAN_PLAN_OPTIONS,
  withAccountType,
  withPotStatus,
} from "./account-form.js";
import type { AccountFieldSet, AccountFormState } from "./account-form.js";

/** An add form of this type with these fields typed. */
const form = (fields: Partial<AccountFormState> = {}): AccountFormState => ({
  ...newAccountForm(),
  ...fields,
});

const getter =
  (values: Record<string, string>) =>
  (key: string): string | null =>
    values[key] ?? null;

describe("the types and options", () => {
  it("lists the nine types the add form offers, with one Property entry and no Mortgage or Overdraft", () => {
    expect(ACCOUNT_FORM_TYPES).toEqual([
      "Current",
      "Saving",
      "Investment",
      "Pension",
      "Property",
      "Credit Card",
      "Loan",
      "Student Loan",
      "Owed",
    ]);
  });

  it("lists Mortgage before Loan on an edit form only", () => {
    const edit = accountFormTypeOptions("Current");
    expect(edit).toHaveLength(10);
    expect(edit.slice(5, 8)).toEqual(["Credit Card", "Mortgage", "Loan"]);
    expect(accountFormTypeOptions("Overdraft")).toEqual(edit);
    // While the Mortgage area is off nothing becomes one; a saved one keeps its type.
    expect(accountFormTypeOptions("Loan", { mortgageOpen: false })).toEqual([
      ...ACCOUNT_FORM_TYPES,
    ]);
    expect(accountFormTypeOptions("Mortgage", { mortgageOpen: false })).toContain("Mortgage");
    expect(accountFormTypeOptions("Nonsense")).toEqual(edit);
    expect(accountFormTypeOptions(null)).toEqual([...ACCOUNT_FORM_TYPES]);
    expect(accountFormTypeOptions(undefined)).not.toContain("Mortgage");
  });

  it("names the student loan plans as stored", () => {
    expect(STUDENT_LOAN_PLAN_OPTIONS.map((o) => o.value)).toEqual([
      "PLAN_1",
      "PLAN_2",
      "PLAN_4",
      "PLAN_5",
      "POSTGRAD",
    ]);
  });

  it("labels every stored kind", () => {
    expect(ACCOUNT_SUBTYPE_LABEL.lifetime_isa).toBe("Lifetime ISA (LISA)");
    expect(ACCOUNT_SUBTYPE_LABEL.btl_mortgage).toBe("Buy-to-let (BTL) mortgage");
    expect(ACCOUNT_SUBTYPE_LABEL.rental).toBe("Rental property");
    expect(ACCOUNT_SUBTYPE_LABEL.car_finance).toBe("Car finance or HP");
    expect(ACCOUNT_SUBTYPE_LABEL.general_investment).toBe("General investment account");
    expect(ACCOUNT_SUBTYPE_LABEL.junior_isa).toBe("Junior ISA");
    // 7 savings + 2 investment + 2 mortgage + 2 property + 3 loan = 16 kinds, and the Junior ISA,
    // which both savings and investments list.
    expect(Object.keys(ACCOUNT_SUBTYPE_LABEL)).toHaveLength(17);
  });
});

describe("accountFieldSet", () => {
  it("an unknown type shows only the common fields", () => {
    expect(accountFieldSet({ type: "Nonsense", name: "X" })).toEqual({
      kind: null,
      interestRate: null,
      monthlyContribution: null,
      creditFields: false,
      mortgageFields: false,
      studentLoanPlan: false,
      potStatus: null,
      overdraft: null,
      balanceHint: null,
      childMoney: null,
      joint: true,
    });
  });

  it("no type at all is the same, and can be joint", () => {
    expect(accountFieldSet({}).kind).toBeNull();
    expect(accountFieldSet({}).joint).toBe(true);
  });

  it("an ISA kind cannot be joint, an empty kind falls back to the name", () => {
    expect(accountFieldSet({ type: "Saving", name: "Pot", accountSubtype: "cash_isa" }).joint).toBe(
      false,
    );
    expect(accountFieldSet({ type: "Saving", name: "My ISA", accountSubtype: "" }).joint).toBe(
      false,
    );
    expect(accountFieldSet({ type: "Saving", name: "Pot", accountSubtype: "" }).joint).toBe(true);
  });
});

describe("changedFields", () => {
  it("keeps only values that differ, with figures compared as numbers", () => {
    expect(
      changedFields(
        { a: "1200", b: "x", c: "", d: "5", e: "abc" },
        { a: "1200.00", b: "y", c: "", d: "", e: "abd" },
      ),
    ).toEqual({ b: "y", d: "", e: "abd" });
  });

  it("an empty value against 0 is a change both ways", () => {
    expect(changedFields({ a: "" }, { a: "0" })).toEqual({ a: "0" });
    expect(changedFields({ a: "0" }, { a: "" })).toEqual({ a: "" });
  });

  it("Infinity is not a figure, so equal-looking text decides", () => {
    // Number("Infinity") is not finite, so "Infinity" and "1e999" differ as text.
    expect(changedFields({ a: "Infinity" }, { a: "1e999" })).toEqual({ a: "1e999" });
  });

  it("a key missing from what opened counts as empty", () => {
    expect(changedFields({} as Record<string, string>, { a: "1", b: "" })).toEqual({ a: "1" });
  });
});

describe("the sign rule", () => {
  it("shows a debt as the positive amount owed, anything else as stored", () => {
    expect(accountBalanceShown("Loan", -900)).toBe("900");
    expect(accountBalanceShown("Current", -50)).toBe("-50");
    expect(accountBalanceShown("Loan", undefined)).toBe("");
    expect(accountBalanceShown("Loan", null)).toBe("");
  });

  it("stores a debt as minus the amount owed, 0 as 0", () => {
    expect(accountBalanceStored("Credit Card", "500")).toBe("-500");
    // A minus typed is the same amount owed: |-500| = 500, stored -500.
    expect(accountBalanceStored("Credit Card", "-500")).toBe("-500");
    expect(accountBalanceStored("Mortgage", "0")).toBe("0");
    expect(accountBalanceStored("Mortgage", "")).toBe("");
    expect(accountBalanceStored("Saving", "500")).toBe("500");
    expect(accountBalanceStored("Saving", "-5")).toBe("-5");
  });
});

describe("resolveSharePercent", () => {
  it("rounds and bounds a joint share to 1 to 99, sole has none", () => {
    expect(resolveSharePercent("joint", 40.4)).toBe(40);
    expect(resolveSharePercent("joint", 40.5)).toBe(41);
    expect(resolveSharePercent("joint", 0)).toBe(1);
    expect(resolveSharePercent("joint", 1)).toBe(1);
    expect(resolveSharePercent("joint", 99)).toBe(99);
    expect(resolveSharePercent("joint", 100)).toBe(99);
    expect(resolveSharePercent("joint", null)).toBe(50);
    expect(resolveSharePercent("sole", 40)).toBeNull();
  });
});

describe("the form's state", () => {
  it("opens a saved account with each figure as text and the term split", () => {
    expect(
      accountFormFromSaved({
        name: "Mortgage",
        type: "Mortgage",
        accountSubtype: "btl_mortgage",
        balance: -200_000,
        interestRate: 4.5,
        monthlyContribution: 1000,
        creditLimit: null,
        promoZeroPercentUntil: null,
        studentLoanPlan: null,
        // 295 months = 24 years (288) and 7 months.
        termMonths: 295,
        fixedRateEndDate: "2028-01-31",
        repaymentType: "repayment",
        linkedAccountId: "h1",
        ownership: "joint",
        sharePercent: 40,
      }),
    ).toEqual({
      name: "Mortgage",
      type: "Mortgage",
      accountSubtype: "btl_mortgage",
      balance: "200000",
      interestRate: "4.5",
      monthlyContribution: "1000",
      studentLoanPlan: "",
      creditLimit: "",
      promoZeroPercentUntil: "",
      termYears: "24",
      termExtraMonths: "7",
      fixedRateEndDate: "2028-01-31",
      repaymentType: "repayment",
      linkedAccountId: "h1",
      ownership: "joint",
      sharePercent: 40,
      isCurrent: null,
      childMoney: false,
      heldBefore: false,
    });
  });

  it("on a form with the pot status, only a saved false opens a past pot; a new one is current", () => {
    const withStatus = { potStatus: true };
    expect(accountFormFromSaved({ type: "Pension", isCurrent: false }, withStatus).isCurrent).toBe(
      false,
    );
    expect(accountFormFromSaved({ type: "Pension", isCurrent: null }, withStatus).isCurrent).toBe(
      true,
    );
    expect(accountFormFromSaved({ type: "Pension", isCurrent: true }, withStatus).isCurrent).toBe(
      true,
    );
    expect(newAccountForm({}, withStatus).isCurrent).toBe(true);
  });

  it("a form without the pot status (web's generic dialog) holds none, even for a past pot", () => {
    expect(accountFormFromSaved({ type: "Pension", isCurrent: false }).isCurrent).toBeNull();
    expect(newAccountForm({ initialType: "Pension" }).isCurrent).toBeNull();
  });

  it("marking a pot past clears its monthly amount, so switching back starts it empty", () => {
    const opened = accountFormFromSaved(
      { type: "Pension", name: "Nest", monthlyContribution: 50 },
      { potStatus: true },
    );
    const past = withPotStatus(opened, false);
    expect(past).toMatchObject({ isCurrent: false, monthlyContribution: "" });
    const back = withPotStatus(past, true);
    expect(back).toMatchObject({ isCurrent: true, monthlyContribution: "" });
    // Back to current with nothing typed clears the stored amount, as web's Pension dialog.
    expect(
      accountFormToSend({ editing: true, opened, current: back, linkedAccountId: "" }),
    ).toEqual({ monthlyContribution: "" });
    // A pot already current keeps what it has.
    expect(withPotStatus(opened, true).monthlyContribution).toBe("50");
  });

  it("a saved past pot switched to current starts with no monthly amount, not the stored one", () => {
    const opened = accountFormFromSaved(
      { type: "Pension", name: "Old", monthlyContribution: 50, isCurrent: false },
      { potStatus: true },
    );
    const current = withPotStatus(opened, true);
    expect(current).toMatchObject({ isCurrent: true, monthlyContribution: "" });
    expect(accountFormToSend({ editing: true, opened, current, linkedAccountId: "" })).toEqual({
      isCurrent: "true",
    });
  });

  it("an empty saved account opens as an empty Current, sole, at the default share", () => {
    // Alike but for the already held answer, which starts on only for an add.
    expect(accountFormFromSaved({})).toEqual({ ...newAccountForm(), heldBefore: false });
    expect(newAccountForm()).toMatchObject({
      type: "Current",
      ownership: "sole",
      sharePercent: 50,
    });
  });

  it("fills what a saved account has and the add form lacks", () => {
    const state = accountFormFromSaved({
      type: "Credit Card",
      creditLimit: 3000,
      promoZeroPercentUntil: "2027-06-30",
      studentLoanPlan: "PLAN_2",
      // 299.6 months rounds to 300 = 25 years and 0 months.
      termMonths: 299.6,
      ownership: "something else",
    });
    expect(state).toMatchObject({
      creditLimit: "3000",
      promoZeroPercentUntil: "2027-06-30",
      studentLoanPlan: "PLAN_2",
      termYears: "25",
      termExtraMonths: "0",
      ownership: "sole",
    });
  });

  it("a figure that is not a number opens empty", () => {
    const state = accountFormFromSaved({
      interestRate: Number.NaN,
      termMonths: Number.POSITIVE_INFINITY,
    });
    expect(state.interestRate).toBe("");
    expect([state.termYears, state.termExtraMonths]).toEqual(["", ""]);
  });

  it("the add form takes its prefill", () => {
    expect(
      newAccountForm({
        initialName: "Home (your estimate)",
        initialType: "Property",
        initialSubtype: "home",
        initialOwnership: "joint",
        initialSharePercent: 40,
      }),
    ).toMatchObject({
      name: "Home (your estimate)",
      type: "Property",
      accountSubtype: "home",
      ownership: "joint",
      sharePercent: 40,
    });
  });
});

describe("accountFormValues", () => {
  const everything = form({
    name: "X",
    accountSubtype: "k",
    balance: "10",
    interestRate: "3",
    monthlyContribution: "20",
    studentLoanPlan: "PLAN_1",
    creditLimit: "1000",
    promoZeroPercentUntil: "2027-01-01",
    termYears: "2",
    termExtraMonths: "3",
    fixedRateEndDate: "2028-01-01",
    repaymentType: "repayment",
    linkedAccountId: "h1",
    ownership: "joint",
    sharePercent: 40,
  });

  it("a current account keeps its overdraft limit and rate and empties every field it does not show", () => {
    expect(accountFormValues({ ...everything, type: "Current" })).toEqual({
      name: "X",
      type: "Current",
      accountSubtype: "",
      balance: "10",
      interestRate: "3",
      monthlyContribution: "",
      studentLoanPlan: "",
      creditLimit: "1000",
      promoZeroPercentUntil: "",
      termMonths: "",
      fixedRateEndDate: "",
      repaymentType: "",
      linkedAccountId: "",
      ownership: "joint",
      sharePercent: "40",
      heldBefore: "true",
    });
  });

  it("a mortgage keeps its own fields, the term as whole months", () => {
    const values = accountFormValues({ ...everything, type: "Mortgage" });
    // 2 years and 3 months = 2 * 12 + 3 = 27 months.
    expect(values).toMatchObject({
      accountSubtype: "k",
      interestRate: "3",
      monthlyContribution: "20",
      termMonths: "27",
      fixedRateEndDate: "2028-01-01",
      repaymentType: "repayment",
      linkedAccountId: "h1",
      creditLimit: "",
      studentLoanPlan: "",
    });
  });

  it("a current account changed to savings posts no limit", () => {
    expect(accountFormValues({ ...everything, type: "Saving" }).creditLimit).toBe("");
  });

  it("a card keeps its credit fields, a student loan its plan", () => {
    expect(accountFormValues({ ...everything, type: "Credit Card" })).toMatchObject({
      creditLimit: "1000",
      promoZeroPercentUntil: "2027-01-01",
      accountSubtype: "",
    });
    expect(accountFormValues({ ...everything, type: "Student Loan" }).studentLoanPlan).toBe(
      "PLAN_1",
    );
  });

  it("a pension posts its status; a past pot keeps no monthly amount", () => {
    expect(accountFormValues({ ...everything, type: "Pension", isCurrent: true })).toMatchObject({
      isCurrent: "true",
      monthlyContribution: "20",
    });
    expect(accountFormValues({ ...everything, type: "Pension", isCurrent: false })).toMatchObject({
      isCurrent: "false",
      monthlyContribution: "",
    });
    // Any other type posts no status, even with isCurrent false held.
    expect("isCurrent" in accountFormValues({ ...everything, type: "Saving" })).toBe(false);
    expect(
      accountFormValues({ ...everything, type: "Saving", isCurrent: false }).monthlyContribution,
    ).toBe("20");
  });

  it("without the pot status, a pension keeps and posts its monthly amount and no status", () => {
    const pension = { ...everything, type: "Pension" };
    expect(accountFormValues(pension).monthlyContribution).toBe("20");
    expect("isCurrent" in accountFormValues(pension)).toBe(false);
    // A saved past pot opened in web's generic dialog: a typed amount is still sent.
    const opened = accountFormFromSaved({ type: "Pension", name: "Old", isCurrent: false });
    expect(
      accountFormToSend({
        editing: true,
        opened,
        current: { ...opened, monthlyContribution: "30" },
        linkedAccountId: "",
      }),
    ).toEqual({ monthlyContribution: "30" });
    expect(
      accountFormToSend({
        editing: false,
        opened: newAccountForm(),
        current: form({ type: "Pension", name: "Nest", balance: "1", monthlyContribution: "30" }),
        linkedAccountId: "",
      }),
    ).toEqual({
      name: "Nest",
      type: "Pension",
      balance: "1",
      monthlyContribution: "30",
      ownership: "sole",
    });
  });

  it("an edit marking a pot past sends the status and clears its monthly amount", () => {
    const opened = accountFormFromSaved(
      { type: "Pension", name: "Nest", monthlyContribution: 50 },
      { potStatus: true },
    );
    expect(
      accountFormToSend({
        editing: true,
        opened,
        current: { ...opened, isCurrent: false },
        linkedAccountId: "",
      }),
    ).toEqual({ isCurrent: "false", monthlyContribution: "" });
    // Untouched, the status is not sent.
    expect(
      accountFormToSend({ editing: true, opened, current: opened, linkedAccountId: "" }),
    ).toEqual({});
  });

  it("an add of a pension sends its status", () => {
    expect(
      accountFormToSend({
        editing: false,
        opened: newAccountForm(),
        current: form({ type: "Pension", name: "Old pot", balance: "100", isCurrent: false }),
        linkedAccountId: "",
      }),
    ).toEqual({
      name: "Old pot",
      type: "Pension",
      balance: "100",
      ownership: "sole",
      isCurrent: "false",
    });
    // A current pot is the stored default, so an add leaves the status out.
    expect(
      accountFormToSend({
        editing: false,
        opened: newAccountForm(),
        current: form({ type: "Pension", name: "Nest", balance: "100", isCurrent: true }),
        linkedAccountId: "",
      }),
    ).toEqual({ name: "Nest", type: "Pension", balance: "100", ownership: "sole" });
  });

  it("a pension cannot be joint, so it is sole with no share", () => {
    expect(accountFormValues({ ...everything, type: "Pension" })).toMatchObject({
      ownership: "sole",
      sharePercent: "",
    });
  });

  it("the term from years alone, months alone, or nothing", () => {
    const term = (termYears: string, termExtraMonths: string) =>
      accountFormValues(form({ type: "Mortgage", termYears, termExtraMonths })).termMonths;
    expect(term("25", "")).toBe("300");
    expect(term("", "6")).toBe("6");
    expect(term("", "")).toBe("");
    // 0 years and 0 months is no term.
    expect(term("0", "0")).toBe("");
    // 0 years and 1 month is 1 month, the smallest term.
    expect(term("0", "1")).toBe("1");
    expect(term("x", "1")).toBe("");
    // 1.5 years = 18 months; 0.4 months more = 18.4, rounded to 18.
    expect(term("1.5", "0.4")).toBe("18");
  });
});

describe("accountFormNeedsPlan", () => {
  it("only a student loan with no plan needs one", () => {
    expect(accountFormNeedsPlan(form({ type: "Student Loan" }))).toBe(true);
    expect(accountFormNeedsPlan(form({ type: "Student Loan", studentLoanPlan: "PLAN_5" }))).toBe(
      false,
    );
    expect(accountFormNeedsPlan(form({ type: "Loan" }))).toBe(false);
  });
});

describe("mortgageLinkChoices", () => {
  const home = { id: "h1", name: "Our house", type: "Property", accountSubtype: "home" };
  const rental = { id: "r1", name: "Flat", type: "Property", accountSubtype: "rental" };
  const plot = { id: "p1", type: "Property", accountSubtype: null };
  const noId = { name: "Draft", type: "Property", accountSubtype: "home" };
  const loan = { id: "l1", name: "Loan", type: "Loan" };
  const mortgage = form({ type: "Mortgage", name: "Mortgage" });

  it("adding: lists the home kind and the unkinded, preselects nothing with two", () => {
    expect(
      mortgageLinkChoices({
        state: mortgage,
        accounts: [home, rental, plot, noId, loan],
        editing: false,
        linkTouched: false,
      }),
    ).toEqual({
      linkable: [
        { id: "h1", name: "Our house" },
        { id: "p1", name: "" },
      ],
      showLinkSelect: true,
      showHomeValue: false,
      linkedAccountId: "",
      propertyIsRental: false,
    });
  });

  it("adding: one property is preselected until the person chooses", () => {
    const input = { state: mortgage, accounts: [home, rental], editing: false };
    expect(mortgageLinkChoices({ ...input, linkTouched: false }).linkedAccountId).toBe("h1");
    expect(mortgageLinkChoices({ ...input, linkTouched: true }).linkedAccountId).toBe("");
  });

  it("adding a buy-to-let mortgage looks for a rental; none asks the property's value", () => {
    const btl = { ...mortgage, accountSubtype: "btl_mortgage" };
    expect(
      mortgageLinkChoices({
        state: btl,
        accounts: [home, rental],
        editing: false,
        linkTouched: false,
      }),
    ).toMatchObject({
      linkable: [{ id: "r1", name: "Flat" }],
      linkedAccountId: "r1",
      propertyIsRental: true,
    });
    expect(
      mortgageLinkChoices({ state: btl, accounts: [home], editing: false, linkTouched: false }),
    ).toEqual({
      linkable: [],
      showLinkSelect: false,
      showHomeValue: true,
      linkedAccountId: "",
      propertyIsRental: true,
    });
  });

  it("editing: keeps the saved link listed even of the other kind, never preselects or asks", () => {
    const btl = { ...mortgage, accountSubtype: "btl_mortgage", linkedAccountId: "" };
    const choices = mortgageLinkChoices({
      state: btl,
      accounts: [home],
      savedLinkedAccountId: "h1",
      editing: true,
      linkTouched: false,
    });
    expect(choices).toMatchObject({
      linkable: [{ id: "h1", name: "Our house" }],
      showLinkSelect: true,
      showHomeValue: false,
      // The typed value wins in an edit, here cleared.
      linkedAccountId: "",
    });
    expect(
      mortgageLinkChoices({ state: mortgage, accounts: [], editing: true, linkTouched: false })
        .showHomeValue,
    ).toBe(false);
  });

  it("anything but a mortgage lists nothing and asks nothing", () => {
    expect(
      mortgageLinkChoices({
        state: form({ type: "Loan", linkedAccountId: "h1" }),
        accounts: [home],
        editing: false,
        linkTouched: false,
      }),
    ).toEqual({
      linkable: [],
      showLinkSelect: false,
      showHomeValue: false,
      linkedAccountId: "",
      propertyIsRental: false,
    });
  });

  it("the typed link stands once chosen", () => {
    expect(
      mortgageLinkChoices({
        state: { ...mortgage, linkedAccountId: "h1" },
        accounts: [home, plot],
        editing: false,
        linkTouched: true,
      }).linkedAccountId,
    ).toBe("h1");
  });
});

describe("withAccountType", () => {
  it("clears the kind and an overdraft rate when the type changes to or from Current", () => {
    const current = form({ type: "Current", interestRate: "39.9", creditLimit: "500" });
    expect(withAccountType(current, "Saving")).toMatchObject({
      type: "Saving",
      interestRate: "",
      creditLimit: "500",
    });
    const saving = form({ type: "Saving", accountSubtype: "cash_isa", interestRate: "4.5" });
    expect(withAccountType(saving, "Current")).toMatchObject({
      type: "Current",
      accountSubtype: "",
      interestRate: "",
    });
  });

  it("keeps the rate between other types and on the same type", () => {
    const saving = form({ type: "Saving", accountSubtype: "cash_isa", interestRate: "4.5" });
    expect(withAccountType(saving, "Investment")).toMatchObject({
      accountSubtype: "",
      interestRate: "4.5",
    });
    const current = form({ type: "Current", interestRate: "39.9" });
    expect(withAccountType(current, "Current").interestRate).toBe("39.9");
  });

  it("clears the rate between a card and Current, where it changes meaning", () => {
    const current = form({ type: "Current", interestRate: "39.9", creditLimit: "1000" });
    expect(withAccountType(current, "Credit Card")).toMatchObject({
      type: "Credit Card",
      interestRate: "",
      creditLimit: "1000",
    });
    const card = form({ type: "Credit Card", interestRate: "24.9" });
    expect(withAccountType(card, "Current").interestRate).toBe("");
  });

  it("shows a debt moved to Current as overdrawn, keeping its stored sign", () => {
    expect(withAccountType(form({ type: "Credit Card", balance: "500" }), "Current").balance).toBe(
      "-500",
    );
    expect(withAccountType(form({ type: "Loan", balance: "1200.5" }), "Current").balance).toBe(
      "-1200.5",
    );
    expect(withAccountType(form({ type: "Credit Card", balance: "0" }), "Current").balance).toBe(
      "0",
    );
    expect(withAccountType(form({ type: "Credit Card", balance: "" }), "Current").balance).toBe("");
  });

  it("shows a current account moved to a debt as the amount owed", () => {
    expect(withAccountType(form({ type: "Current", balance: "-500" }), "Loan").balance).toBe("500");
    expect(withAccountType(form({ type: "Current", balance: "300" }), "Credit Card").balance).toBe(
      "300",
    );
  });

  it("leaves the shown amount of a debt moved to a type that cannot be overdrawn (CH-4)", () => {
    expect(withAccountType(form({ type: "Credit Card", balance: "500" }), "Saving").balance).toBe(
      "500",
    );
    expect(withAccountType(form({ type: "Loan", balance: "500" }), "Credit Card").balance).toBe(
      "500",
    );
    expect(withAccountType(form({ type: "Current", balance: "-20" }), "Saving").balance).toBe(
      "-20",
    );
  });
});

const sends = (editing: boolean, was: boolean, is: boolean) =>
  accountFormToSend({
    editing,
    opened: form({ type: "Saving", name: "Bonus", heldBefore: was }),
    current: form({ type: "Saving", name: "Bonus", heldBefore: is }),
    linkedAccountId: "",
  }).heldBefore;

describe("the already held answer", () => {
  it("starts on for an add, and as saved for an edit", () => {
    expect(newAccountForm().heldBefore).toBe(true);
    expect(accountFormFromSaved({ type: "Saving", heldBefore: true }).heldBefore).toBe(true);
    expect(accountFormFromSaved({ type: "Saving", heldBefore: false }).heldBefore).toBe(false);
    // An account from before the question keeps the history it has.
    expect(accountFormFromSaved({ type: "Saving" }).heldBefore).toBe(false);
  });

  it("an add sends only new money; an edit sends only a change", () => {
    expect(sends(false, true, true)).toBeUndefined();
    expect(sends(false, true, false)).toBe("false");
    expect(sends(true, true, true)).toBeUndefined();
    expect(sends(true, false, false)).toBeUndefined();
    expect(sends(true, false, true)).toBe("true");
    expect(sends(true, true, false)).toBe("false");
  });

  it("is read back from a posted form as true or false, anything else not at all", () => {
    expect(accountFieldsFromValues(getter({ heldBefore: "true" }))).toEqual({ heldBefore: true });
    expect(accountFieldsFromValues(getter({ heldBefore: "false" }))).toEqual({ heldBefore: false });
    expect(accountFieldsFromValues(getter({ heldBefore: "yes" }))).toEqual({});
  });

  it("is asked in the words of the kind of account", () => {
    expect(
      ["Saving", "Pension", "Credit Card", "Mortgage", "Property", "Owed", undefined].map(
        heldBeforeKind,
      ),
    ).toEqual(["money", "money", "debt", "debt", "home", "owedToYou", "money"]);
  });
});

describe("accountFormToSend", () => {
  it("an edit whose type change leaves the stored balance as it was sends no balance", () => {
    const opened = form({ type: "Credit Card", name: "Card", balance: "500" });
    // As withAccountType shows it: 500 owed is -500 on Current, the same stored figure.
    const moved = { ...opened, type: "Current", balance: "-500" };
    expect(
      accountFormToSend({ editing: true, opened, current: moved, linkedAccountId: "" }),
    ).toEqual({ type: "Current" });
    expect(
      accountFormToSend({
        editing: true,
        opened,
        current: { ...moved, balance: "-600" },
        linkedAccountId: "",
      }),
    ).toMatchObject({ type: "Current", balance: "-600" });
  });

  it("an add of a current account sends its overdraft limit and rate only when typed", () => {
    expect(
      accountFormToSend({
        editing: false,
        opened: form(),
        current: form({ type: "Current", name: "Bank", balance: "-120.5" }),
        linkedAccountId: "",
      }),
    ).toEqual({ name: "Bank", type: "Current", ownership: "sole", balance: "-120.5" });
    expect(
      accountFormToSend({
        editing: false,
        opened: form(),
        current: form({
          type: "Current",
          name: "Bank",
          balance: "-120.5",
          creditLimit: "500",
          interestRate: "39.9",
        }),
        linkedAccountId: "",
      }),
    ).toEqual({
      name: "Bank",
      type: "Current",
      ownership: "sole",
      // An overdrawn current account keeps its sign: -120.50 is sent as typed.
      balance: "-120.5",
      creditLimit: "500",
      interestRate: "39.9",
    });
  });

  it("an add of a card sends its credit fields empty, nothing else empty, the debt negative", () => {
    expect(
      accountFormToSend({
        editing: false,
        opened: form(),
        current: form({ type: "Credit Card", name: "Card", balance: "250", interestRate: "20" }),
        linkedAccountId: "",
      }),
    ).toEqual({
      name: "Card",
      type: "Credit Card",
      ownership: "sole",
      creditLimit: "",
      promoZeroPercentUntil: "",
      // 250 owed is stored as -250.
      balance: "-250",
      interestRate: "20",
    });
  });

  it("an add of a student loan sends its plan even empty; a saving its kind", () => {
    expect(
      accountFormToSend({
        editing: false,
        opened: form(),
        current: form({ type: "Student Loan", name: "SL" }),
        linkedAccountId: "",
      }),
    ).toEqual({ name: "SL", type: "Student Loan", ownership: "sole", studentLoanPlan: "" });
    expect(
      accountFormToSend({
        editing: false,
        opened: form(),
        current: form({ type: "Saving", name: "S" }),
        linkedAccountId: "",
      }),
    ).toEqual({ name: "S", type: "Saving", ownership: "sole", accountSubtype: "" });
  });

  it("an add sends the link given, not the typed one", () => {
    expect(
      accountFormToSend({
        editing: false,
        opened: form(),
        current: form({ type: "Mortgage", name: "M", linkedAccountId: "" }),
        linkedAccountId: "h1",
      }),
    ).toEqual({
      name: "M",
      type: "Mortgage",
      ownership: "sole",
      accountSubtype: "",
      linkedAccountId: "h1",
    });
  });

  it("a joint add sends its share", () => {
    expect(
      accountFormToSend({
        editing: false,
        opened: form(),
        current: form({ name: "J", ownership: "joint", sharePercent: 30 }),
        linkedAccountId: "",
      }),
    ).toEqual({ name: "J", type: "Current", ownership: "joint", sharePercent: "30" });
  });

  it("an edit sends what changed, the share with the ownership", () => {
    const opened = form({ name: "A", balance: "1200", ownership: "sole" });
    expect(
      accountFormToSend({
        editing: true,
        opened,
        current: { ...opened, balance: "1200.00" },
        linkedAccountId: "",
      }),
    ).toEqual({});
    expect(
      accountFormToSend({
        editing: true,
        opened,
        current: { ...opened, ownership: "joint", sharePercent: 50 },
        linkedAccountId: "",
      }),
    ).toEqual({ ownership: "joint", sharePercent: "50" });
  });

  it("an edit from joint to sole sends no share", () => {
    const opened = form({ name: "A", ownership: "joint", sharePercent: 40 });
    expect(
      accountFormToSend({
        editing: true,
        opened,
        current: { ...opened, ownership: "sole" },
        linkedAccountId: "",
      }),
    ).toEqual({ ownership: "sole" });
  });

  it("an edit's cleared balance is not sent, a new debt balance is sent negative", () => {
    const opened = form({ type: "Loan", name: "L", balance: "900" });
    expect(
      accountFormToSend({
        editing: true,
        opened,
        current: { ...opened, balance: "" },
        linkedAccountId: "",
      }),
    ).toEqual({});
    expect(
      accountFormToSend({
        editing: true,
        opened,
        current: { ...opened, balance: "0" },
        linkedAccountId: "",
      }),
    ).toEqual({ balance: "0" });
  });
});

describe("accountFieldsFromValues", () => {
  it("reads every field, empty ones as cleared", () => {
    expect(
      accountFieldsFromValues(
        getter({
          ownership: "joint",
          sharePercent: "40.4",
          accountSubtype: "",
          studentLoanPlan: "PLAN_2",
          balance: "-250.556",
          creditLimit: "",
          promoZeroPercentUntil: "2027-06-30",
          interestRate: "4.125",
          monthlyContribution: "",
          termMonths: "300",
          fixedRateEndDate: "",
          repaymentType: "interest-only",
          linkedAccountId: "h1",
        }),
      ),
    ).toEqual({
      ownership: "joint",
      // 40.4 rounds to 40.
      sharePercent: 40,
      accountSubtype: null,
      studentLoanPlan: "PLAN_2",
      // -250.556 to 2 dp: -25055.6 rounds to -25056, over 100 is -250.56.
      balance: -250.56,
      creditLimit: null,
      promoZeroPercentUntil: "2027-06-30",
      // 4.125 + epsilon, times 100 = 412.5 and a hair, rounds to 413: 4.13.
      interestRate: 4.13,
      monthlyContribution: null,
      termMonths: 300,
      fixedRateEndDate: null,
      repaymentType: "interest-only",
      linkedAccountId: "h1",
    });
  });

  it("leaves out what was not posted, and an empty balance", () => {
    expect(accountFieldsFromValues(getter({}))).toEqual({});
    expect(accountFieldsFromValues(getter({ balance: "", studentLoanPlan: "" }))).toEqual({});
  });

  it("reads a pot's status as true or false, anything else not at all", () => {
    expect(accountFieldsFromValues(getter({ isCurrent: "true" }))).toEqual({ isCurrent: true });
    expect(accountFieldsFromValues(getter({ isCurrent: "false" }))).toEqual({ isCurrent: false });
    expect(accountFieldsFromValues(getter({ isCurrent: "" }))).toEqual({});
    expect(accountFieldsFromValues(getter({ isCurrent: "yes" }))).toEqual({});
  });

  it("sole clears the share; an unknown ownership sends neither", () => {
    expect(accountFieldsFromValues(getter({ ownership: "sole", sharePercent: "40" }))).toEqual({
      ownership: "sole",
      sharePercent: null,
    });
    expect(accountFieldsFromValues(getter({ ownership: "both", sharePercent: "40" }))).toEqual({
      sharePercent: 40,
    });
  });

  it("bounds the share to 1 to 100 and drops one that is not a number", () => {
    expect(accountFieldsFromValues(getter({ sharePercent: "0" }))).toEqual({ sharePercent: 1 });
    expect(accountFieldsFromValues(getter({ sharePercent: "1" }))).toEqual({ sharePercent: 1 });
    expect(accountFieldsFromValues(getter({ sharePercent: "100" }))).toEqual({ sharePercent: 100 });
    expect(accountFieldsFromValues(getter({ sharePercent: "150" }))).toEqual({ sharePercent: 100 });
    expect(accountFieldsFromValues(getter({ sharePercent: "x" }))).toEqual({});
    expect(accountFieldsFromValues(getter({ sharePercent: "" }))).toEqual({});
  });

  it("drops a figure that is not a number", () => {
    expect(accountFieldsFromValues(getter({ balance: "x", creditLimit: "y" }))).toEqual({});
  });

  it("takes a term of 1 to 600 whole months, rounded", () => {
    const term = (termMonths: string) => accountFieldsFromValues(getter({ termMonths })).termMonths;
    expect(term("1")).toBe(1);
    expect(term("600")).toBe(600);
    // 0.4 rounds to 0, below 1; 600.4 rounds to 600; 600.5 rounds to 601, above 600.
    expect(term("0.4")).toBeUndefined();
    expect(term("600.4")).toBe(600);
    expect(term("600.5")).toBeUndefined();
    expect(term("0")).toBeUndefined();
    expect(term("x")).toBeUndefined();
    expect(term("")).toBeNull();
  });

  it("takes only the two repayment types", () => {
    const repay = (repaymentType: string) =>
      accountFieldsFromValues(getter({ repaymentType })).repaymentType;
    expect(repay("repayment")).toBe("repayment");
    expect(repay("interest-only")).toBe("interest-only");
    expect(repay("part")).toBeUndefined();
    expect(repay("")).toBeNull();
  });
});

describe("accountRequestFrom", () => {
  it("an add posts the name, type and fields", () => {
    expect(
      accountRequestFrom({
        editing: false,
        get: getter({ name: "Pot", type: "Saving", balance: "10" }),
        homeValue: null,
      }),
    ).toEqual({ kind: "create", body: { name: "Pot", type: "Saving", balance: 10 } });
  });

  it("an add with no name or type posts them as null", () => {
    expect(accountRequestFrom({ editing: false, get: getter({}), homeValue: null })).toEqual({
      kind: "create",
      body: { name: null, type: null },
    });
  });

  it("a mortgage with a home value and no link adds both, the mortgage without its type", () => {
    expect(
      accountRequestFrom({
        editing: false,
        get: getter({ name: "M", type: "Mortgage", balance: "-1000", linkedAccountId: "" }),
        // 250000.126 to 2 dp is 250000.13.
        homeValue: 250_000.126,
      }),
    ).toEqual({
      kind: "createWithProperty",
      body: { mortgage: { name: "M", balance: -1000 }, property: { balance: 250_000.13 } },
    });
  });

  it("a home value of 0, below, not a number or none, or a link, adds the mortgage alone", () => {
    for (const homeValue of [0, -1, Number.NaN, Number.POSITIVE_INFINITY, null]) {
      expect(
        accountRequestFrom({
          editing: false,
          get: getter({ name: "M", type: "Mortgage" }),
          homeValue,
        }).kind,
      ).toBe("create");
    }
    expect(
      accountRequestFrom({
        editing: false,
        get: getter({ name: "M", type: "Mortgage", linkedAccountId: "h1" }),
        homeValue: 100,
      }),
    ).toEqual({ kind: "create", body: { name: "M", type: "Mortgage", linkedAccountId: "h1" } });
    // The smallest value above 0 still adds both: 0.01.
    expect(
      accountRequestFrom({
        editing: false,
        get: getter({ name: "M", type: "Mortgage" }),
        homeValue: 0.01,
      }).kind,
    ).toBe("createWithProperty");
  });

  it("a home value on a loan is ignored", () => {
    expect(
      accountRequestFrom({
        editing: false,
        get: getter({ name: "L", type: "Loan" }),
        homeValue: 100,
      }).kind,
    ).toBe("create");
  });

  it("an edit sends the name and type only when posted, and nothing is none", () => {
    expect(
      accountRequestFrom({ editing: true, get: getter({ interestRate: "4.2" }), homeValue: null }),
    ).toEqual({ kind: "update", body: { interestRate: 4.2 } });
    expect(
      accountRequestFrom({ editing: true, get: getter({ name: "", type: "Loan" }), homeValue: 5 }),
    ).toEqual({ kind: "update", body: { name: "", type: "Loan" } });
    expect(accountRequestFrom({ editing: true, get: getter({}), homeValue: null })).toEqual({
      kind: "none",
    });
  });
});

describe("propertyPrefillFor", () => {
  it("with no mortgage, a home held solely", () => {
    expect(propertyPrefillFor([])).toEqual({
      name: "Home (your estimate)",
      subtype: "home",
      ownership: "sole",
      sharePercent: null,
    });
  });

  it("the one unlinked joint residential mortgage gives a joint home at its share", () => {
    expect(
      propertyPrefillFor([
        { id: "m1", type: "Mortgage", name: "Mortgage", ownership: "joint", sharePercent: 40 },
        { id: "m2", type: "Mortgage", name: "Old", linkedAccountId: "h1" },
      ]),
    ).toEqual({
      name: "Home (your estimate)",
      subtype: "home",
      ownership: "joint",
      sharePercent: 40,
      linkMortgage: { id: "m1" },
    });
  });

  it("only a buy-to-let one gives a rental, with its version", () => {
    expect(
      propertyPrefillFor([
        { id: "b1", type: "Mortgage", accountSubtype: "btl_mortgage", updatedAt: "v1" },
      ]),
    ).toEqual({
      name: "Buy-to-let property",
      subtype: "rental",
      ownership: "sole",
      sharePercent: null,
      linkMortgage: { id: "b1", updatedAt: "v1" },
    });
  });

  it("two that could be it, or one with no id, give a home linked to nothing", () => {
    const sole = propertyPrefillFor([
      { id: "m1", type: "Mortgage" },
      { id: "m2", type: "Mortgage" },
    ]);
    expect(sole.linkMortgage).toBeUndefined();
    expect(propertyPrefillFor([{ type: "Mortgage" }]).linkMortgage).toBeUndefined();
    // A joint mortgage with no share saved suggests no share.
    expect(
      propertyPrefillFor([{ id: "m1", type: "Mortgage", ownership: "joint" }]).sharePercent,
    ).toBeNull();
  });
});

describe("the field set of every type (each label as web shows it)", () => {
  const debtRate = { label: "Interest rate (APR) (optional)" };
  const debtMonthly = { label: "Minimum payment each month (optional)" };
  const none = {
    kind: null,
    interestRate: null,
    monthlyContribution: null,
    creditFields: false,
    mortgageFields: false,
    studentLoanPlan: false,
    potStatus: null,
    overdraft: null,
    balanceHint: null,
    childMoney: null,
  };
  const kindOf = (label: string) => expect.objectContaining({ label });
  const cases: Array<[string, Omit<AccountFieldSet, "joint">]> = [
    [
      "Current",
      {
        ...none,
        overdraft: {
          limit: {
            label: "Arranged overdraft limit (optional)",
            hint: "The limit your bank agreed, even if you are not overdrawn now.",
          },
          rate: { label: "Overdraft interest rate (EAR) (optional)" },
        },
        balanceHint: "This can be below zero if the account is overdrawn.",
      },
    ],
    [
      "Saving",
      {
        ...none,
        kind: kindOf("Kind of account (optional)"),
        interestRate: { label: "Interest rate (AER)" },
        monthlyContribution: { label: "Saved each month" },
        childMoney: { fixedOn: false },
      },
    ],
    [
      "Investment",
      {
        ...none,
        kind: kindOf("Kind of account (optional)"),
        interestRate: {
          label: "Estimated annual return (%)",
          hint: "Investment returns can go down as well as up.",
        },
        monthlyContribution: { label: "Saved each month" },
        childMoney: { fixedOn: false },
      },
    ],
    [
      "Pension",
      {
        ...none,
        interestRate: { label: "Assumed growth a year (optional)" },
        monthlyContribution: {
          label: "Extra paid in each month (optional)",
          hint: "Enter the full amount going in each month and include any top-up from the provider. If you pay £80 and the provider adds £20, enter £100.",
        },
        // Web's Pension dialog's "Pot status" (E12 S12 ruling 2).
        potStatus: {
          legend: "Pot status",
          options: [
            {
              value: "current",
              label: "Current pot",
              description: "Active workplace or personal pension",
            },
            { value: "past", label: "Past pot", description: "Previous employer or frozen pot" },
          ],
        },
      },
    ],
    ["Property", { ...none, kind: kindOf("Home or rental") }],
    [
      "Credit Card",
      { ...none, interestRate: debtRate, monthlyContribution: debtMonthly, creditFields: true },
    ],
    [
      "Loan",
      {
        ...none,
        kind: kindOf("Kind of loan (optional)"),
        interestRate: debtRate,
        monthlyContribution: debtMonthly,
      },
    ],
    [
      "Mortgage",
      {
        ...none,
        kind: kindOf("Kind of mortgage (optional)"),
        interestRate: { label: "Interest rate (optional)" },
        monthlyContribution: { label: "Monthly payment (optional)" },
        mortgageFields: true,
      },
    ],
    ["Student Loan", { ...none, studentLoanPlan: true }],
    ["Owed", none],
  ];

  it.each(cases)("%s", (type, expected) => {
    const { joint: _joint, ...set } = accountFieldSet({ type, name: "X" });
    expect(set).toEqual(expected);
  });

  it("each kind select lists its own options", () => {
    const values = (type: string) =>
      accountFieldSet({ type }).kind?.options.map((o) => o.value) ?? [];
    expect(values("Saving")).toHaveLength(8);
    expect(values("Saving")).toContain("junior_isa");
    expect(values("Investment")).toEqual([
      "stocks_and_shares_isa",
      "general_investment",
      "junior_isa",
    ]);
    expect(values("Property")).toEqual(["home", "rental"]);
    expect(values("Loan")).toEqual(["car_finance", "buy_now_pay_later", "other_loan"]);
    expect(values("Mortgage")).toEqual(["residential_mortgage", "btl_mortgage"]);
  });
});

describe("the edges the move keeps", () => {
  it("a saved null figure or term opens empty, not as 0", () => {
    const state = accountFormFromSaved({ interestRate: null, termMonths: null });
    expect(state.interestRate).toBe("");
    expect([state.termYears, state.termExtraMonths]).toEqual(["", ""]);
  });

  it("an add sends an empty name and type as they are", () => {
    expect(
      accountFormToSend({
        editing: false,
        opened: form(),
        current: form({ name: "", type: "" }),
        linkedAccountId: "",
      }),
    ).toEqual({ name: "", type: "", ownership: "sole" });
  });

  it("a joint account's rename sends no share", () => {
    const opened = form({ name: "A", ownership: "joint", sharePercent: 40 });
    expect(
      accountFormToSend({
        editing: true,
        opened,
        current: { ...opened, name: "B" },
        linkedAccountId: "",
      }),
    ).toEqual({ name: "B" });
  });

  it("rounds a half-penny up despite binary fractions", () => {
    // 1.005 is held as 1.00499999999999989..., so times 100 is just under 100.5; adding
    // Number.EPSILON first lifts it over, and it rounds to 101: 1.01.
    expect(accountFieldsFromValues(getter({ balance: "1.005" }))).toEqual({ balance: 1.01 });
  });

  it("the prefill ignores other types and mortgages with no id when counting", () => {
    // One mortgage with an id, plus a loan and a mortgage with no id: still the one.
    expect(
      propertyPrefillFor([
        { id: "m1", type: "Mortgage" },
        { id: "l1", type: "Loan" },
        { type: "Mortgage" },
      ]).linkMortgage,
    ).toEqual({ id: "m1" });
  });

  it("the prefill prefers the one residential mortgage over a buy-to-let one", () => {
    expect(
      propertyPrefillFor([
        { id: "b1", type: "Mortgage", accountSubtype: "btl_mortgage" },
        { id: "m1", type: "Mortgage", accountSubtype: "residential_mortgage" },
      ]),
    ).toMatchObject({ subtype: "home", linkMortgage: { id: "m1" } });
  });
});

/** The ids of the sections listed for this input, in order. */
const sectionIds = (input: Parameters<typeof accountFormSections>[0]) =>
  accountFormSections(input).map((s) => s.id);

describe("accountFormSections", () => {
  const ids = sectionIds;
  const none = { showsOwnership: false, showsProperty: false };

  it("always opens with the account and its amount, in that order", () => {
    expect(accountFormSections({ type: "Saving", ...none })).toEqual([
      { id: "about", heading: "About the account" },
      { id: "amount", heading: "What it is worth" },
    ]);
  });

  it("adds the overdraft after the amount for a current account only, before ownership", () => {
    expect(
      accountFormSections({ type: "Current", showsOwnership: true, showsProperty: false }),
    ).toEqual([
      { id: "about", heading: "About the account" },
      { id: "amount", heading: "Balance" },
      { id: "overdraft", heading: "Overdraft" },
      { id: "ownership", heading: "Who it belongs to" },
    ]);
    for (const type of ["Saving", "Credit Card", "Owed"]) {
      expect(ids({ type, ...none })).toEqual(["about", "amount"]);
    }
  });

  it("calls the amount what you owe for a debt, what you are owed for money owed to you, a balance for a current account, and what it is worth otherwise", () => {
    for (const type of ["Mortgage", "Loan", "Credit Card", "Student Loan"]) {
      expect(accountFormSections({ type, ...none })[1]?.heading).toBe("What you owe");
    }
    for (const type of ["Saving", "Investment", "Pension", "Property"]) {
      expect(accountFormSections({ type, ...none })[1]?.heading).toBe("What it is worth");
    }
    expect(accountFormSections({ type: "Current", ...none })[1]?.heading).toBe("Balance");
    expect(accountFormSections({ type: "Owed", ...none })[1]?.heading).toBe("What you are owed");
  });

  it("shows who it belongs to only when the form shows ownership", () => {
    expect(ids({ type: "Saving", showsOwnership: true, showsProperty: false })).toEqual([
      "about",
      "amount",
      "ownership",
    ]);
    expect(ids({ type: "Saving", showsOwnership: false, showsProperty: false })).toEqual([
      "about",
      "amount",
    ]);
  });

  it("adds the mortgage term for a mortgage only, after ownership", () => {
    expect(ids({ type: "Mortgage", showsOwnership: true, showsProperty: false })).toEqual([
      "about",
      "amount",
      "ownership",
      "mortgageTerm",
    ]);
    expect(ids({ type: "Loan", showsOwnership: true, showsProperty: false })).toEqual([
      "about",
      "amount",
      "ownership",
    ]);
  });

  it("adds the property last for a mortgage that asks for one, and never for another type", () => {
    expect(
      accountFormSections({ type: "Mortgage", showsOwnership: false, showsProperty: true }),
    ).toEqual([
      { id: "about", heading: "About the account" },
      { id: "amount", heading: "What you owe" },
      { id: "mortgageTerm", heading: "Mortgage term" },
      { id: "property", heading: "The property" },
    ]);
    expect(ids({ type: "Property", showsOwnership: false, showsProperty: true })).toEqual([
      "about",
      "amount",
    ]);
  });

  it("treats an unknown or missing type as an asset with no mortgage sections", () => {
    expect(ids({ type: null, showsOwnership: false, showsProperty: true })).toEqual([
      "about",
      "amount",
    ]);
    expect(accountFormSections({ type: "Nope", ...none })[1]?.heading).toBe("What it is worth");
  });
});

describe("types and kinds outside the UK", () => {
  const kinds = [
    { value: "cash_isa" },
    { value: "easy_access" },
    { value: "lifetime_isa" },
    { value: "stocks_and_shares_isa" },
  ];

  it("offers no Student Loan, and every other type", () => {
    expect(accountFormTypeOptions(null, { ukRules: false })).toEqual(
      ACCOUNT_FORM_TYPES.filter((type) => type !== "Student Loan"),
    );
  });

  it("keeps Student Loan for an account already saved as one", () => {
    expect(accountFormTypeOptions("Student Loan", { ukRules: false })).toContain("Student Loan");
  });

  it("offers no ISA kind, except the one an account is saved as", () => {
    const offered = (saved: string | null) =>
      accountKindOptions(kinds, saved, { ukRules: false }).map((o) => o.value);
    expect(offered(null)).toEqual(["easy_access"]);
    expect(offered("cash_isa")).toEqual(["cash_isa", "easy_access"]);
    expect(accountKindOptions(kinds)).toEqual(kinds);
  });
});

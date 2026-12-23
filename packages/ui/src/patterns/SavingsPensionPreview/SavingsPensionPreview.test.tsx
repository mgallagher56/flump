import { SAMPLE_HOUSEHOLDS } from "@flump/finance-engine";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vite-plus/test";
import { SavingsPensionPreview } from "./SavingsPensionPreview";
import {
  savingsPensionList,
  savingsPensionRoot,
  savingsPensionSplit,
} from "./SavingsPensionPreview.styles";

// Worked by hand from the sample households (packages/finance-engine/src/sample-households.ts and
// the fixtures under src/sample-households/). No account stores a monthly saving, so 12 months of
// interest at an AER is balance x AER. Both earn 35,000 with 5% from the employee and an employer
// rate of 4% (from SAMPLE_HOUSEHOLDS):
//   paid in by the employee: 35,000 x 5% = 1,750 a year / 12 = 145.83, shown as £146.
//   paid in by the employer: 35,000 x 4% = 1,400 a year / 12 = 116.67, shown as £117.
//   paid in each month in total: 1,750 + 1,400 = 3,150 a year / 12 = 262.50, shown as £263.
//
// renter (renter.ts):
//   savings: Cash ISA 8,500 at 4.1% AER (the current account is not a savings account).
//   interest over 12 months: 8,500 x 0.041 = 348.50, shown as £349.
//   pension pot: Workplace pension 31,000.
//
// homeowner (homeowner.ts):
//   savings: Cash and emergency savings 5,000 at 3.5% AER.
//   interest over 12 months: 5,000 x 0.035 = 175.
//   pension pot: Workplace and personal pension 21,000.
describe("SavingsPensionPreview", () => {
  it("shows the renter's savings, the interest estimate and what is paid in", () => {
    render(<SavingsPensionPreview household="renter" id="sp" />);

    const isa = within(screen.getByTestId("sp-savings-list-sample-renter-cash-isa"));
    expect(isa.getByText("Cash ISA")).toBeDefined();
    expect(isa.getByText("4.1% AER")).toBeDefined();
    expect(isa.getByText("£8,500")).toBeDefined();
    expect(screen.queryByText("Current account")).toBeNull();

    const interest = within(screen.getByTestId("sp-interest"));
    expect(interest.getByText("Estimated interest over the next 12 months")).toBeDefined();
    expect(interest.getByText("£349")).toBeDefined();

    const pot = within(screen.getByTestId("sp-pots-sample-renter-pension"));
    expect(pot.getByText("Workplace pension")).toBeDefined();
    expect(pot.getByText("£31,000")).toBeDefined();
    expect(within(screen.getByTestId("sp-paid-in-total")).getByText("£263")).toBeDefined();
    expect(within(screen.getByTestId("sp-paid-in-you")).getByText("£146")).toBeDefined();
    expect(within(screen.getByTestId("sp-paid-in-employer")).getByText("£117")).toBeDefined();
  });

  it("puts the monthly total before the employee and employer split", () => {
    render(<SavingsPensionPreview household="renter" id="sp-order" />);
    const total = screen.getByTestId("sp-order-paid-in-total");
    const split = screen.getByTestId("sp-order-paid-in");
    expect(within(total).getByText("Paid in each month")).toBeDefined();
    // DOCUMENT_POSITION_FOLLOWING (4): the split comes after the total.
    expect(total.compareDocumentPosition(split) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
  });

  it("keeps the basis of the estimate in an info tip, shown on press", () => {
    render(<SavingsPensionPreview household="renter" id="sp-tip" />);
    const note = "Estimated from the salary and contribution rates saved.";
    expect(screen.queryByText(note)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "About Paid in each month" }));
    expect(screen.getByText(note)).toBeDefined();
  });

  it("shows the homeowner's savings, pension pot and contributions", () => {
    render(<SavingsPensionPreview household="homeowner" id="sp-owner" />);

    const cash = within(screen.getByTestId("sp-owner-savings-list-sample-homeowner-cash"));
    expect(cash.getByText("Cash and emergency savings")).toBeDefined();
    expect(cash.getByText("3.5% AER")).toBeDefined();
    expect(cash.getByText("£5,000")).toBeDefined();
    expect(within(screen.getByTestId("sp-owner-interest")).getByText("£175")).toBeDefined();

    const pot = within(screen.getByTestId("sp-owner-pots-sample-homeowner-pension"));
    expect(pot.getByText("Workplace and personal pension")).toBeDefined();
    expect(pot.getByText("£21,000")).toBeDefined();

    const you = within(screen.getByTestId("sp-owner-paid-in-you"));
    expect(you.getByText("Paid in by the employee")).toBeDefined();
    expect(you.getByText("£146")).toBeDefined();
    const employer = within(screen.getByTestId("sp-owner-paid-in-employer"));
    expect(employer.getByText("Paid in by the employer")).toBeDefined();
    expect(employer.getByText("£117")).toBeDefined();
    expect(within(screen.getByTestId("sp-owner-paid-in-total")).getByText("£263")).toBeDefined();
  });

  it("sets no target, suggests nothing and keeps to one headline at most", () => {
    const { container } = render(<SavingsPensionPreview household="homeowner" id="sp-copy" />);
    const text = container.textContent ?? "";
    expect(text).not.toMatch(/target|should|consider|increase|boost|more/i);
    expect(container.querySelector('[data-hero-figure], [data-testid$="-hero"]')).toBeNull();
    // Every figure uses tabular numbers through its recipe.
    for (const figure of screen.getAllByText(/£/)) {
      expect(figure.className).toMatch(/tabular-nums|fv-num_tabular-nums/);
    }
  });
});

describe("SavingsPensionPreview savings list", () => {
  it("leaves debts out of the savings list", () => {
    render(<SavingsPensionPreview household="renter" id="sp" />);
    // The renter's credit card is a debt, so it is not a savings row.
    expect(screen.queryByTestId("sp-savings-list-sample-renter-card")).toBeNull();
    expect(screen.getByTestId("sp-savings-list-sample-renter-cash-isa")).toBeDefined();
  });
});

const renter = SAMPLE_HOUSEHOLDS.renter;

/** Shows the renter with other accounts or rates; the sample is put back after each test. */
const showRenter = (
  { accounts = renter.fixture.accounts, profile = {}, employerSaved = true },
  className?: string,
) => {
  SAMPLE_HOUSEHOLDS.renter = {
    ...renter,
    pensionEmployerPercent: employerSaved ? 4 : Number.NaN,
    fixture: { ...renter.fixture, accounts, profile: { ...renter.fixture.profile, ...profile } },
  };
  return render(<SavingsPensionPreview className={className} household="renter" id="sp" />);
};
const paidIn = (part: string) =>
  screen.getByTestId(`sp-paid-in-${part}`).lastElementChild?.textContent;

const words = (id: string) => screen.getByTestId(id).firstElementChild?.childElementCount;

describe("SavingsPensionPreview, what is not saved", () => {
  afterEach(() => {
    SAMPLE_HOUSEHOLDS.renter = renter;
  });

  it("has no savings section and no pots for a household with neither", () => {
    showRenter({ accounts: [{ id: "c", name: "Current account", type: "Current", balance: 900 }] });
    expect(screen.queryByRole("heading", { name: "Savings" })).toBeNull();
    expect(screen.queryByRole("list", { name: "Pension pots" })).toBeNull();
    expect(paidIn("total")).toBe("£263");
  });

  it("names the employee's rate as not set, and the total with it", () => {
    showRenter({ profile: { pensionPercent: undefined } });
    expect(paidIn("you")).toBe("Not set");
    expect(paidIn("employer")).toBe("£117");
    expect(paidIn("total")).toBe("Not set");
  });

  it("names the employer's rate as not set, and the total with it", () => {
    showRenter({ employerSaved: false });
    expect(paidIn("you")).toBe("£146");
    expect(paidIn("employer")).toBe("Not set");
    expect(paidIn("total")).toBe("Not set");
  });

  it("names every payment as not set when there is no salary", () => {
    showRenter({ profile: { annualSalary: 0 } });
    expect(["you", "employer", "total"].map(paidIn)).toEqual(["Not set", "Not set", "Not set"]);
  });

  it("shows a rate to two decimal places", () => {
    showRenter({
      accounts: [{ id: "s", name: "Saver", type: "Saving", balance: 100, interestRate: 4.126 }],
    });
    expect(screen.getByText("4.13% AER")).toBeDefined();
  });

  it("gives a pension pot no second line", () => {
    showRenter({});
    expect(words("sp-savings-list-sample-renter-cash-isa")).toBe(2);
    expect(words("sp-pots-sample-renter-pension")).toBe(1);
  });

  it("adds a class it is given, and nothing in its place without one", () => {
    const { unmount } = showRenter({});
    const plain = screen.getByTestId("sp").className;
    expect(plain).toBe(savingsPensionRoot());
    expect(screen.getByTestId("sp-pots").className).toBe(savingsPensionList());
    expect(screen.getByTestId("sp-paid-in").className).toBe(
      `${savingsPensionList()} ${savingsPensionSplit()}`,
    );
    unmount();
    showRenter({}, "mine");
    expect(screen.getByTestId("sp").className).toBe(`${plain} mine`);
  });
});

import {
  STUDENT_LOAN_PAYMENT_LINES,
  STUDENT_LOAN_PENSION,
  STUDENT_LOAN_PENSION_ENTRY,
  STUDENT_LOAN_PENSION_LINES,
} from "@flump/copy/studentLoanPension";
import { ONBOARDING_SEED_STORAGE_KEY } from "@flump/finance-engine";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { asAtTaxYear } from "../../patterns/TakeHomeDeltaPanel/copy";
import { StudentLoanPensionCalculator } from "./StudentLoanPensionCalculator";

const NOW = new Date("2026-12-22T12:00:00Z");
const show = (props: Parameters<typeof StudentLoanPensionCalculator>[0] = {}) =>
  render(<StudentLoanPensionCalculator now={NOW} persistSeed={false} {...props} />);

/** One side's list, as the label and figure of each row. */
const rows = (name: string) =>
  within(screen.getByRole("list", { name }))
    .getAllByRole("listitem")
    .map((row) => [...row.children].map((cell) => cell.textContent));
const choose = (name: string, value: string) =>
  fireEvent.change(screen.getByRole("combobox", { name }), { target: { value } });

afterEach(() => {
  localStorage.clear();
});

describe("StudentLoanPensionCalculator", () => {
  it("shows the worked example, both sides in the same rows", () => {
    show();
    expect(screen.getByText("£1,200", { selector: "[data-density] *" })).toBeDefined();
    // 1,200 / 0.63 = 1,904.76. Repaid: 8,615 x 9% = 775.35; 6,710.24 x 9% = 603.92.
    expect(rows(STUDENT_LOAN_PENSION.loan)).toEqual([
      ["Extra paid to the loan", "£1,200"],
      ["Loan repaid from pay", "£775"],
      ["Paid into a pension", "£0"],
      ["Loan left after the year without interest added", "£43,025"],
    ]);
    expect(rows(STUDENT_LOAN_PENSION.pension)).toEqual([
      ["Extra paid to the loan", "£0"],
      ["Loan repaid from pay", "£604"],
      ["Paid into a pension", "£1,905"],
      ["Loan left after the year without interest added", "£44,396"],
    ]);
  });

  it("keeps what each side cannot show in view, not behind a control", () => {
    show();
    for (const line of [...STUDENT_LOAN_PAYMENT_LINES, ...STUDENT_LOAN_PENSION_LINES]) {
      expect(screen.getByText(line).closest("[hidden]")).toBeNull();
    }
    expect(screen.queryByText(/Repayments on this plan are 9%/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: STUDENT_LOAN_PENSION.working }));
    expect(
      screen.getByText("Repayments on this plan are 9% of pay above £29,385 a year."),
    ).toBeDefined();
    expect(screen.getAllByTestId("projection-notice")).toHaveLength(1);
  });

  it("adds the postgraduate loan's row, and hides that switch when it is the plan", () => {
    show();
    fireEvent.click(screen.getByRole("switch", { name: STUDENT_LOAN_PENSION.alsoPostgrad }));
    // 17,000 x 6% = 1,020. 1,200 / 0.57 = 2,105.26, so 14,894.74 x 6% = 893.68.
    const label = "Postgraduate loan repaid from pay";
    expect(rows(STUDENT_LOAN_PENSION.loan)[2]).toEqual([label, "£1,020"]);
    expect(rows(STUDENT_LOAN_PENSION.pension)[2]).toEqual([label, "£894"]);
    choose(STUDENT_LOAN_PENSION.plan, "postgrad");
    expect(screen.queryByRole("switch")).toBeNull();
    expect(rows(STUDENT_LOAN_PENSION.loan)).toHaveLength(4);
  });

  it.each([
    [{ balance: 0 }, STUDENT_LOAN_PENSION.nothingOwed],
    [{ balance: 1500 }, STUDENT_LOAN_PENSION.clearedWithinYear],
    [{ salary: 0 }, STUDENT_LOAN_PENSION.payTooLow],
    [{ monthly: null }, STUDENT_LOAN_PENSION.needsFigures],
  ])("shows one line and no figure for %j", (initialValues, line) => {
    show({ initialValues });
    expect(screen.getByTestId("student-loan-pension-notice").textContent).toBe(line);
    expect(screen.queryByRole("list")).toBeNull();
    expect(screen.queryByTestId("projection-notice")).toBeNull();
  });

  it.each([
    STUDENT_LOAN_PENSION.salary,
    STUDENT_LOAN_PENSION.balance,
    STUDENT_LOAN_PENSION.monthly,
  ])("asks for a cleared figure, never £0: %s", (label) => {
    show();
    const box = screen.getByRole("textbox", { name: new RegExp(label) });
    fireEvent.focus(box);
    fireEvent.change(box, { target: { value: "" } });
    fireEvent.blur(box);
    expect(screen.getByTestId("student-loan-pension-notice").textContent).toBe(
      STUDENT_LOAN_PENSION.needsFigures,
    );
  });

  it("refuses Scotland in a year with no Scottish rates", () => {
    show({ now: new Date("2027-05-01T12:00:00Z") });
    expect(screen.getByTestId("tax-rates-status-banner")).toBeDefined();
    choose(STUDENT_LOAN_PENSION.region, "SCOTLAND");
    expect(screen.getByTestId("student-loan-pension-notice").textContent).toMatch(
      /^Scottish Income Tax rates for 2027\/28 are not published yet/,
    );
  });

  it("keeps no figure for sign-up", () => {
    const onSave = vi.fn();
    show({ onSaveAndContinue: onSave });
    fireEvent.click(screen.getByRole("button", { name: "Continue to sign up" }));
    expect(onSave).toHaveBeenCalledWith({
      inferredModules: ["tax", "debt", "pension"],
      timestamp: expect.any(Number),
    });
  });

  it("hides its own title when embedded, with no skipped heading level", () => {
    const { unmount } = show();
    expect(
      screen.getByRole("heading", { level: 2, name: STUDENT_LOAN_PENSION_ENTRY.title }),
    ).toBeDefined();
    unmount();
    show({ embedded: true });
    expect(screen.queryByText(STUDENT_LOAN_PENSION_ENTRY.title)).toBeNull();
    expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(2);
  });
});

const signUp = () => fireEvent.click(screen.getByRole("button", { name: "Continue to sign up" }));

const slide = (name: string, value: number) =>
  fireEvent.change(screen.getByRole("slider", { name }), { target: { value: String(value) } });

const names = () => screen.getAllByRole("button").map((button) => button.textContent);

describe("StudentLoanPensionCalculator inputs and sign-up", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("works the figures out from a new salary and a new balance", () => {
    show();
    slide(STUDENT_LOAN_PENSION.salary, 40_000);
    // (40,000 - 29,385) x 9% = 955.35.
    expect(rows(STUDENT_LOAN_PENSION.loan)[1]).toEqual(["Loan repaid from pay", "£955"]);
    slide(STUDENT_LOAN_PENSION.balance, 20_000);
    // 20,000 - 1,200 - 955.35 = 17,844.65.
    expect(rows(STUDENT_LOAN_PENSION.loan)[3]).toEqual([
      "Loan left after the year without interest added",
      "£17,845",
    ]);
  });

  it("keeps the plan when a list sends a value it does not have", () => {
    const failed = vi.fn((event: Event) => event.preventDefault());
    window.addEventListener("error", failed);
    show();
    const before = rows(STUDENT_LOAN_PENSION.loan);
    choose(STUDENT_LOAN_PENSION.plan, "not a plan");
    window.removeEventListener("error", failed);
    expect(failed).not.toHaveBeenCalled();
    expect(rows(STUDENT_LOAN_PENSION.loan)).toEqual(before);
  });

  it("reads today's tax year when it is given no date", () => {
    vi.useFakeTimers({ toFake: ["Date"], now: NOW });
    render(<StudentLoanPensionCalculator persistSeed={false} />);
    expect(screen.getByText(asAtTaxYear("2026/27"))).toBeDefined();
    expect(rows(STUDENT_LOAN_PENSION.loan)[1]).toEqual(["Loan repaid from pay", "£775"]);
  });

  it("starts sign-up's hand-over by default, and never when told not to", () => {
    const { unmount } = render(
      <StudentLoanPensionCalculator now={NOW} onSaveAndContinue={vi.fn()} />,
    );
    signUp();
    expect(localStorage.getItem(ONBOARDING_SEED_STORAGE_KEY)).not.toBeNull();
    localStorage.clear();
    unmount();
    show({ onSaveAndContinue: vi.fn() });
    signUp();
    expect(localStorage.length).toBe(0);
  });

  it("sends the visitor to the sign-up page with no callback", () => {
    const goTo = vi.spyOn(window.location, "href", "set").mockImplementation(() => {});
    show();
    signUp();
    expect(goTo.mock.calls).toEqual([["/signup"]]);
  });

  it("has no sign-up button when the page asks for none", () => {
    const { unmount } = show();
    const others = names().filter((name) => !name.includes("Continue to sign up"));
    expect(names()).toHaveLength(others.length + 1);
    unmount();
    show({ ctaText: null });
    expect(names()).toEqual(others);
  });

  it("names the year's rates only beside an estimate, and only when they are not final", () => {
    const { unmount } = show();
    expect(screen.queryByTestId("tax-rates-status-banner")).toBeNull();
    unmount();
    // 2027/28 rates are not all published, and with no balance there is no estimate to warn about.
    show({ now: new Date("2027-05-01T12:00:00Z"), initialValues: { balance: 0 } });
    expect(screen.queryByTestId("tax-rates-status-banner")).toBeNull();
  });
});

import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import MortgageEstimatesContainer from "./MortgageEstimatesContainer";

/**
 * What the person sees in the cases a mutation run showed MortgageEstimatesContainer.test.tsx does
 * not check: the saved figures one by one, missing data and what each input of the two tools does.
 */

const router = vi.hoisted(() => ({
  loaderData: undefined as object | undefined,
  navigate: vi.fn(),
}));

vi.mock("react-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-router")>()),
  useLoaderData: () => router.loaderData,
  useNavigate: () => router.navigate,
}));

/** £12,000 a year is under the personal allowance and the National Insurance threshold: £1,000 a month. */
const profile = {
  annualSalary: 12_000,
  employmentType: "employed",
  taxRegion: "ENGLAND",
  studentLoanPlans: [],
  pensionPercent: 0,
  isSalarySacrifice: false,
};
const budgetEntry = (id: string, category: string, amount: number, isEssential = false) => ({
  id,
  name: id,
  category,
  amount,
  frequency: "monthly",
  isEssential,
  isIncome: false,
});
const budgetEntries = [
  budgetEntry("Groceries", "food", 300, true),
  budgetEntry("Rent", "housing", 450, true),
  budgetEntry("Rainy day", "savings", 50),
  budgetEntry("Cinema", "entertainment", 30),
];
const loan = {
  id: "l1",
  name: "Car loan",
  type: "Loan",
  balance: -2000,
  interestRate: 5,
  monthlyContribution: 100,
};

const show = (loaderData: object | undefined) => {
  router.loaderData = loaderData;
  return render(
    <MemoryRouter>
      <MortgageEstimatesContainer />
    </MemoryRouter>,
  );
};
const hero = () => screen.getByTestId("mortgage-estimates-hero").textContent;
const card = (label: string) =>
  screen.getByText(label).closest<HTMLElement>("[data-kpi-card]")?.textContent;
const turnOn = (name: string) => screen.getByRole<HTMLInputElement>("switch", { name });
const setField = (name: string, value: string) => {
  const input = screen.getByRole("textbox", { name });
  fireEvent.change(input, { target: { value } });
  fireEvent.blur(input);
};
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const result = (id: string) => screen.getByTestId(id).textContent;

beforeEach(() => {
  router.navigate.mockReset();
});

describe("MortgageEstimatesContainer: the saved figures", () => {
  it("shows what is left before housing and each figure it comes from", () => {
    show({ accounts: [loan], accountDetails: [], budgetEntries, userProfile: profile });
    expect(card("Take-home pay")).toContain("£1,000");
    expect(card("Essentials without housing")).toContain("£300");
    expect(card("Debt payments")).toContain("£100");
    // 1,000 - 300 - 100, with savings and other spending left in.
    expect(hero()).toContain("£600");
  });

  it("subtracts planned savings and other spending only once asked", () => {
    show({ accounts: [loan], accountDetails: [], budgetEntries, userProfile: profile });
    const savings = turnOn("Subtract planned savings");
    const other = turnOn("Subtract other spending");
    expect([savings.checked, other.checked]).toEqual([false, false]);
    fireEvent.click(savings);
    expect(hero()).toContain("£550");
    fireEvent.click(other);
    expect(hero()).toContain("£520");
  });

  it("with nothing loaded, says what to add and opens the page to add it on", () => {
    show(undefined);
    expect(hero()).toContain("Not set");
    press("Open Profile");
    press("Open Budget");
    expect(router.navigate.mock.calls).toEqual([["/app/profile"], ["/app/budget"]]);
  });
});

describe("MortgageEstimatesContainer: the tools", () => {
  it("works out a loan from the payment, term, deposit and buying costs typed", () => {
    show({ userProfile: profile });
    setField("Monthly payment input", "500");
    setField("Interest rate input", "0");
    setField("Term in years input", "20");
    // £500 × 240 months.
    expect(result("loan-from-payment-result")).toContain("~£120,000");
    press("Deposit and buying costs");
    fireEvent.change(screen.getByLabelText(/^Deposit/), { target: { value: "30000" } });
    fireEvent.change(screen.getByLabelText(/^Other buying costs/), { target: { value: "5000" } });
    // 120,000 + 30,000 - 5,000 = £145,000, and 120 / 145 = 82.8%.
    expect(result("loan-from-payment-result")).toContain(
      "Property price ~£145,000, loan to value 83%",
    );
  });

  it("works out a range from both incomes, both multiples, the deposit and buying costs typed", () => {
    show({ userProfile: profile });
    const tab = screen.getByRole("tab", { name: "From income" });
    fireEvent.mouseDown(tab);
    fireEvent.click(tab);
    setField("Yearly income before tax input", "30000");
    // 30,000 × 4 to 30,000 × 4.5.
    expect(result("income-multiple-result")).toContain("~£120,000 to ~£135,000");
    setField("Another person's yearly income input", "10000");
    setField("Lower multiple of yearly income", "3");
    setField("Upper multiple of yearly income", "5");
    // 40,000 × 3 to 40,000 × 5.
    expect(result("income-multiple-result")).toContain("~£120,000 to ~£200,000");
    press("Deposit and buying costs");
    const panel = within(screen.getByRole("tabpanel", { name: "From income" }));
    fireEvent.change(panel.getByLabelText(/^Deposit/), { target: { value: "30000" } });
    fireEvent.change(panel.getByLabelText(/^Other buying costs/), { target: { value: "5000" } });
    // Each loan + 25,000: 120 / 145 = 82.8% and 200 / 225 = 88.9%.
    expect(result("income-multiple-result")).toContain(
      "Property price ~£145,000 to ~£225,000, loan to value 83% to 89%",
    );
  });

  it("estimates stamp duty on the price the income range comes to", () => {
    show({ userProfile: profile });
    const tab = screen.getByRole("tab", { name: "From income" });
    fireEvent.mouseDown(tab);
    fireEvent.click(tab);
    setField("Yearly income before tax input", "40000");
    setField("Lower multiple of yearly income", "5");
    setField("Upper multiple of yearly income", "5");
    press("Deposit and buying costs");
    const panel = within(screen.getByRole("tabpanel", { name: "From income" }));
    fireEvent.change(panel.getByLabelText(/^Deposit/), { target: { value: "52500" } });
    press("Stamp duty estimate");
    fireEvent.click(screen.getByRole("radio", { name: "England or Northern Ireland" }));
    fireEvent.click(screen.getByRole("radio", { name: "No" }));
    // 40,000 × 5 + 52,500 = 252,500, which buys at £250,000 plus 2% of the 125,000 above 125,000.
    expect(result("stamp-duty-result")).toContain("Estimated stamp duty: ~£2,500");
  });
});

import { MORTGAGE_ESTIMATE_STANDALONE_NOTICE } from "@flump/finance-engine";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import MortgageEstimatesContainer from "./MortgageEstimatesContainer";

const mockLoaderData = vi.fn();

vi.mock("react-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-router")>();
  return {
    ...actual,
    useLoaderData: () => mockLoaderData(),
  };
});

const setField = (name: string | RegExp, value: string) => {
  const input = screen.getByRole("textbox", { name });
  fireEvent.change(input, { target: { value } });
  fireEvent.blur(input);
};

const notice = () => screen.getByRole("note", { name: "Guidance, not advice" }).textContent ?? "";

describe("MortgageEstimatesContainer", () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    mockLoaderData.mockReturnValue({
      accounts: [],
      accountDetails: [],
      budgetEntries: [
        {
          id: "b1",
          name: "Groceries",
          amount: 500,
          frequency: "monthly",
          category: "food",
          isEssential: true,
          isIncome: false,
        },
        {
          id: "b2",
          name: "Rent",
          amount: 900,
          frequency: "monthly",
          category: "housing",
          isEssential: true,
          isIncome: false,
        },
        {
          id: "b3",
          name: "ISA",
          amount: 200,
          frequency: "monthly",
          category: "savings",
          isEssential: false,
          isIncome: false,
        },
      ],
      userProfile: {
        annualSalary: 45_000,
        employmentType: "employed",
        taxRegion: "ENGLAND",
        studentLoanPlans: [],
        pensionPercent: 0,
        isSalarySacrifice: false,
        housingStatus: "renting",
        monthlyHousingCost: 900,
      },
    });
  });

  it("renders hero, 3 KPIs, standing notice, and all three tools without the word affordable", () => {
    const { container } = render(
      <MemoryRouter>
        <MortgageEstimatesContainer />
      </MemoryRouter>,
    );

    expect(screen.getByRole("heading", { name: "Mortgage estimates" })).not.toBeNull();
    expect(screen.getByTestId("mortgage-estimates-hero").textContent).toContain(
      "Left each month before housing",
    );
    expect(screen.getByText("Take-home pay")).not.toBeNull();
    expect(screen.getByText("Essentials without housing")).not.toBeNull();
    expect(screen.getByText("Debt payments")).not.toBeNull();
    expect(screen.getByText(MORTGAGE_ESTIMATE_STANDALONE_NOTICE)).not.toBeNull();
    expect(container.textContent?.toLowerCase()).not.toContain("affordab");
  });

  it("switches between the three tools and updates hero when planned savings toggle changes", () => {
    render(
      <MemoryRouter>
        <MortgageEstimatesContainer />
      </MemoryRouter>,
    );

    const heroBefore = screen.getByTestId("mortgage-estimates-hero").textContent;
    fireEvent.click(screen.getByRole("switch", { name: "Subtract planned savings" }));
    const heroAfter = screen.getByTestId("mortgage-estimates-hero").textContent;
    expect(heroAfter).not.toEqual(heroBefore);

    fireEvent.click(screen.getByRole("tab", { name: "From income" }));
    expect(screen.getByTestId("income-multiple-result").textContent).toContain(
      "~£180,000 to ~£203,000",
    );

    // Rate change lives on Mortgage (collapsible sections spec, choice F).
    expect(screen.queryByRole("tab", { name: "If rates change" })).toBeNull();
  });

  it("uses the saved remaining term in months, not rounded to whole years", () => {
    // 235 months / 12 = 19.583 years, shown as 19.58. Rounding to years would show 20.
    mockLoaderData.mockReturnValue({
      ...mockLoaderData(),
      accounts: [
        {
          id: "m1",
          type: "Mortgage",
          propertyCategory: "residential",
          balance: 180_000,
          interestRate: 4.5,
          remainingTermMonths: 235,
          remainingTermYears: 20,
        },
      ],
    });
    render(
      <MemoryRouter>
        <MortgageEstimatesContainer />
      </MemoryRouter>,
    );
    const term = screen.getByRole("textbox", { name: "Term in years input" }) as HTMLInputElement;
    expect(term.value).toBe("19.58");
  });

  it.each([
    { balance: 180_000, interestRate: 4.5, shown: true },
    { balance: 180_000, interestRate: null, shown: false },
    { balance: 0, interestRate: 4.5, shown: false },
  ])(
    "links a saved mortgage to the rate change on Mortgage (balance $balance, rate $interestRate)",
    ({ balance, interestRate, shown }) => {
      mockLoaderData.mockReturnValue({
        ...mockLoaderData(),
        accounts: [
          {
            id: "m1",
            type: "Mortgage",
            propertyCategory: "residential",
            balance,
            interestRate,
            remainingTermMonths: 235,
            remainingTermYears: 20,
          },
        ],
      });
      render(
        <MemoryRouter>
          <MortgageEstimatesContainer />
        </MemoryRouter>,
      );
      const link = screen.queryByRole("link", {
        name: "See what a rate change would do to your mortgage",
      });
      if (shown) {
        expect(link?.getAttribute("href")).toBe("/app/mortgage?tool=rate-change");
      } else {
        expect(link).toBeNull();
      }
    },
  );

  it("assumes 25 years when no mortgage term is saved", () => {
    render(
      <MemoryRouter>
        <MortgageEstimatesContainer />
      </MemoryRouter>,
    );
    const term = screen.getByRole("textbox", { name: "Term in years input" }) as HTMLInputElement;
    expect(term.value).toBe("25");
  });

  it("asks where the property is with no prefill and adds the unverified lead once a stamp duty figure shows", () => {
    // Saved tax region is ENGLAND, but nothing is prefilled: England, Northern Ireland and Wales
    // share one income tax region and have different property taxes (E39 MA7).
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    render(
      <MemoryRouter>
        <MortgageEstimatesContainer />
      </MemoryRouter>,
    );
    expect(notice().startsWith("Unverified estimate.")).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "Stamp duty estimate" }));
    for (const name of ["England or Northern Ireland", "Scotland", "Wales"]) {
      expect((screen.getByRole("radio", { name }) as HTMLInputElement).checked).toBe(false);
    }

    const price = screen.getByLabelText(/Property price/);
    fireEvent.change(price, { target: { value: "250000" } });
    fireEvent.blur(price);
    fireEvent.click(screen.getByRole("radio", { name: "England or Northern Ireland" }));
    fireEvent.click(screen.getByRole("radio", { name: "No" }));

    // SDLT £250,000, standard rates: 2% x (250,000 - 125,000) = £2,500.
    expect(screen.getByTestId("stamp-duty-result").textContent).toContain(
      "Estimated stamp duty: ~£2,500",
    );
    expect(notice().startsWith("Unverified estimate.")).toBe(true);
    // Scenario only: nothing is sent.
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it("takes stamp duty off the deposit with the loan tool's price, and asks for a price only where no tool gives one (E39 S1c)", () => {
    render(
      <MemoryRouter>
        <MortgageEstimatesContainer />
      </MemoryRouter>,
    );
    setField("Monthly payment input", "750");
    setField("Interest rate input", "0");
    fireEvent.click(screen.getByRole("button", { name: "Deposit and buying costs" }));
    const deposit = screen.getByLabelText(/^Deposit/);
    fireEvent.change(deposit, { target: { value: "27500" } });
    fireEvent.blur(deposit);

    // 0% over 25 years: £750 x 300 = £225,000. Before the tax answers: 225,000 + 27,500 =
    // £252,500 -> ~£253,000, LTV 89.1% -> 89%.
    const loanText = () => screen.getByTestId("loan-from-payment-result").textContent ?? "";
    expect(loanText()).toContain("Property price ~£253,000, loan to value 89%");

    fireEvent.click(screen.getByRole("button", { name: "Stamp duty estimate" }));
    expect(screen.queryByLabelText(/Property price/)).toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: "England or Northern Ireland" }));
    fireEvent.click(screen.getByRole("radio", { name: "No" }));

    // SDLT: the largest price with price + tax <= £252,500 is £250,000 (2% x 125,000 = £2,500).
    expect(screen.getByTestId("stamp-duty-result").textContent).toContain(
      "Estimated stamp duty: ~£2,500",
    );
    expect(loanText()).toContain("Property price ~£250,000, loan to value 90%");
    expect(
      screen
        .getByRole("note", { name: "Guidance, not advice" })
        .textContent?.startsWith("Unverified estimate."),
    ).toBe(true);
  });

  it("asks for a rate when the tax pushes the loan to value past every default band", () => {
    render(
      <MemoryRouter>
        <MortgageEstimatesContainer />
      </MemoryRouter>,
    );
    const payment = screen.getByRole("textbox", { name: "Monthly payment input" });
    fireEvent.change(payment, { target: { value: "1000" } });
    fireEvent.blur(payment);
    fireEvent.click(screen.getByRole("button", { name: "Deposit and buying costs" }));
    const deposit = screen.getByLabelText(/^Deposit/);
    fireEvent.change(deposit, { target: { value: "21000" } });
    fireEvent.blur(deposit);

    // £1,000 over 25 years, no rate typed, deposit £21,000. Without tax the 90% band fits: loan at
    // 4.49% (1.0037417^300 = 3.0667) is £180,094.18, price £201,094.18, LTV 89.56%.
    // With SDLT the 90% band gives P = 199,602.18 (2% x 74,602.18 = 1,492.04, floored £1,492;
    // 199,602.18 + 1,492 = 201,094.18), LTV 90.23% > 90%; lower bands are higher still. No band.
    fireEvent.click(screen.getByRole("button", { name: "Stamp duty estimate" }));
    expect(screen.queryByLabelText(/Property price/)).toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: "England or Northern Ireland" }));
    fireEvent.click(screen.getByRole("radio", { name: "No" }));
    expect(screen.getByTestId("stamp-duty-empty").textContent).toBe(
      "No default rate fits once the tax comes off your deposit. Enter an interest rate to see an estimate.",
    );
  });
});

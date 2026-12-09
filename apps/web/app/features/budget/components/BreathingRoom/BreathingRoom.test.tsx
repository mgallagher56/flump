import { figureKnown, figureUnknown } from "@flump/finance-engine";
import type { EssentialCommitments, MonthsOfCover } from "@flump/finance-engine";
import { SECTION_OPEN_STORAGE_KEY } from "@repo/ui";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vite-plus/test";
import { BreathingRoom } from "./BreathingRoom";

/** Essential spending of £2,800 a month, with no debt or essential savings. */
const commitments: EssentialCommitments = {
  essentialsExcludingDebt: 2800,
  accountMinimums: 0,
  minimumsEstimated: false,
  budgetDebtPayments: 0,
  debtCommitment: 0,
  total: 2800,
  essentialSavings: 0,
};

const known = (months: number, liquidCash: number) =>
  figureKnown<MonthsOfCover>({
    months,
    liquidCash,
    monthlyEssentials: 2800,
    commitments: {} as MonthsOfCover["commitments"],
    workings: {
      months: {
        kind: "formula",
        figureLabel: "breathing room",
        sentence: `£${liquidCash.toLocaleString("en-GB")} savings ÷ £2,800 essentials = ${months} months.`,
      },
      liquidCash: {
        kind: "sum",
        figureLabel: "money to draw on",
        parts: [{ labelKey: "s1", label: "Savings", sign: "+", amount: liquidCash }],
        total: liquidCash,
      },
      monthlyEssentials: {
        kind: "sum",
        figureLabel: "essential spending each month",
        parts: [{ labelKey: "e1", label: "Essentials", sign: "+", amount: 2800 }],
        total: 2800,
      },
    },
  });

describe("BreathingRoom", () => {
  beforeEach(() => localStorage.removeItem(SECTION_OPEN_STORAGE_KEY));

  it("closed with no figure yet, its summary says what to add", () => {
    render(<BreathingRoom figure={figureUnknown(["budgetEssentials"], "not-set")} />);
    expect(screen.getByTestId("breathing-room-summary").textContent).toBe(
      "Add your essential spending to see your Breathing room.",
    );
  });

  it("is one section with its what-if, closed to a summary that keeps the saved figure", () => {
    render(<BreathingRoom figure={known(1.5, 4200)} whatIf={<p>What-if</p>} />);
    const section = screen.getByRole("region", { name: "How long your money lasts" });
    const toggle = within(section).getByRole("button", { name: "How long your money lasts" });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(screen.getByTestId("breathing-room-summary").textContent).toBe(
      "Breathing room: about 1.5 months.",
    );
    fireEvent.click(toggle);
    expect(within(section).getByText("What-if")).toBeDefined();
    expect(
      within(section).getByText("How long your savings would cover the essentials."),
    ).toBeDefined();
    // Saved figures never sit inside a modelling zone.
    expect(section.closest('[data-testid="scenario-zone"]')).toBeNull();
  });

  it("shows the engine's figure in one result card", () => {
    const { container } = render(<BreathingRoom figure={known(1.5, 4200)} />);
    fireEvent.click(screen.getByRole("button", { name: "How long your money lasts" }));
    const cards = screen.getAllByRole("group", { name: "Breathing room" });
    expect(cards).toHaveLength(1);
    expect(cards[0].textContent).toContain("About 1.5 months");
    expect(container.querySelector('[data-figure="monthsOfCover"]')?.textContent).toBe(
      "1.5 months",
    );
  });

  it("says plainly where the figure comes from, with a link to Savings (owner item 31)", () => {
    const { container } = render(<BreathingRoom figure={known(1.5, 4200)} />);
    const source = screen.getByTestId("breathing-room-source");
    // 4,200 / 2,800 = 1.5 months: the two figures the engine divided.
    expect(source.textContent).toBe(
      "From your savings of £4,200 and essentials of £2,800 a month. View your savings accounts",
    );
    expect(
      container.querySelector('[data-figure="monthsOfCover.monthlyEssentials"]')?.textContent,
    ).toBe("£2,800");
  });

  it("shows what it counts beside the result card", () => {
    render(<BreathingRoom basis={<div id="basis">Basis</div>} figure={known(1.5, 4200)} />);
    expect(screen.getByTestId("basis")).toBeDefined();
  });

  it("shows no scene of its own: the page icon is the budget page's one illustration", () => {
    const { container, rerender } = render(<BreathingRoom figure={known(1.5, 4200)} />);
    expect(container.querySelector("[data-scene]")).toBeNull();
    rerender(<BreathingRoom figure={figureUnknown(["budgetEssentials"], "not-set")} />);
    expect(container.querySelector("[data-scene]")).toBeNull();
  });

  it("says more than ten years rather than a large month count", () => {
    render(<BreathingRoom figure={known(130, 364_000)} />);
    fireEvent.click(screen.getByRole("button", { name: "How long your money lasts" }));
    expect(screen.getByRole("group").textContent).toContain("More than 10 years");
  });

  it("prompts for essential spending when the figure is not known, with no zero", () => {
    const { container } = render(
      <BreathingRoom figure={figureUnknown(["budgetEssentials"], "not-set")} />,
    );
    expect(screen.getByText("Add your essential spending to see this.")).toBeDefined();
    expect(container.querySelector("[data-figure]")).toBeNull();
    expect(screen.queryByTestId("breathing-room-source")).toBeNull();
  });

  it("keeps the detail behind the FigureWorking button", () => {
    render(<BreathingRoom figure={known(1.5, 4200)} />);
    expect(screen.getByRole("button", { name: "How breathing room is worked out" })).toBeDefined();
    expect(screen.queryByText(/minimum debt payments/)).toBeNull();
  });

  it("renders FigureWorking for breathing room, savings and essential spending when workings are provided", () => {
    const figureWithWorkings = figureKnown<MonthsOfCover>({
      months: 1.5,
      liquidCash: 4200,
      monthlyEssentials: 2800,
      commitments,
      workings: {
        months: {
          kind: "formula",
          figureLabel: "breathing room",
          sentence: "£4,200 savings ÷ £2,800 essentials = 1.5 months.",
        },
        liquidCash: {
          kind: "sum",
          figureLabel: "money to draw on",
          parts: [{ labelKey: "s1", label: "Saver", sign: "+", amount: 4200 }],
          total: 4200,
        },
        monthlyEssentials: {
          kind: "sum",
          figureLabel: "essential spending each month",
          parts: [{ labelKey: "r1", label: "Rent", sign: "+", amount: 2800 }],
          total: 2800,
        },
      },
    });
    render(<BreathingRoom figure={figureWithWorkings} />);
    fireEvent.click(screen.getByRole("button", { name: "How long your money lasts" }));
    expect(screen.getByRole("button", { name: "How breathing room is worked out" })).toBeDefined();
    expect(
      screen.getByRole("button", { name: "How money to draw on is worked out" }),
    ).toBeDefined();
    expect(
      screen.getByRole("button", { name: "How essential spending each month is worked out" }),
    ).toBeDefined();
    const source = screen.getByTestId("breathing-room-source");
    expect(source.querySelectorAll("button")).toHaveLength(0);
    expect(
      document.querySelector('[data-working-id="breathing-room-savings-working"]'),
    ).not.toBeNull();
    expect(
      document.querySelector('[data-working-id="breathing-room-essentials-working"]'),
    ).not.toBeNull();
  });
});

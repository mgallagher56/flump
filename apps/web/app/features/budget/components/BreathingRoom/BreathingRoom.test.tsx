import { figureKnown, figureUnknown } from "@flump/finance-engine";
import type { MonthsOfCover } from "@flump/finance-engine";
import { SECTION_OPEN_STORAGE_KEY } from "@repo/ui";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vite-plus/test";
import { BreathingRoom } from "./BreathingRoom";

const known = (months: number, liquidCash: number) =>
  figureKnown<MonthsOfCover>({
    months,
    liquidCash,
    monthlyEssentials: 2800,
    keptIncome: 0,
    monthlyFromSavings: 2800,
    coveredByIncome: false,
    choices: { excludedAccountIds: [], keptIncomeIds: [] },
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

  it("remembers whether the section was opened under its own key", () => {
    render(<BreathingRoom figure={known(1.5, 4200)} />);
    const toggle = screen.getByRole("button", { name: "How long your money lasts" });
    fireEvent.click(toggle);
    expect(localStorage.getItem(SECTION_OPEN_STORAGE_KEY)).toBe('{"budget.money-lasts":true}');
    // Closed is the default, so closing it again stores nothing.
    fireEvent.click(toggle);
    expect(localStorage.getItem(SECTION_OPEN_STORAGE_KEY)).toBeNull();
  });

  it("puts the edit button in the section's corner, shown while the section is closed", () => {
    render(
      <BreathingRoom
        action={<button type="button">Edit breathing room</button>}
        figure={known(1.5, 4200)}
      />,
    );
    const button = screen.getByRole("button", { name: "Edit breathing room" });
    // Outside the closed content, so it is reachable without opening the section.
    expect(button.closest('[aria-hidden="true"]')).toBeNull();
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

  it("puts no source line or what-it-counts drawer under the card (owner, 20 Dec 2026)", () => {
    const { container } = render(<BreathingRoom figure={known(1.5, 4200)} />);
    fireEvent.click(screen.getByRole("button", { name: "How long your money lasts" }));
    expect(screen.queryByTestId("breathing-room-source")).toBeNull();
    expect(container.textContent).not.toContain("From your savings of");
    expect(container.textContent).not.toContain("What Breathing room counts");
    expect(
      container.querySelector('[data-working-id="breathing-room-savings-working"]'),
    ).toBeNull();
    expect(
      container.querySelector('[data-working-id="breathing-room-essentials-working"]'),
    ).toBeNull();
  });

  // The unit setup draws react-router's Link as its words, so the words are checked here; the
  // story checks the link itself.
  it("links to Savings from inside its info pop-up", async () => {
    render(<BreathingRoom figure={known(1.5, 4200)} />);
    expect(screen.queryByText("View your savings accounts")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "How breathing room is worked out" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("View your savings accounts")).toBeDefined();
  });

  it("links to Savings from its info tip while the figure is not known", async () => {
    render(<BreathingRoom figure={figureUnknown(["budgetEssentials"], "not-set")} />);
    fireEvent.click(screen.getByRole("button", { name: "About Breathing room" }));
    expect(await screen.findByText(/View your savings accounts/)).toBeDefined();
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
});

import { expectPageRules } from "@repo/ui/testing";
import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test, vi } from "vite-plus/test";
import customRender from "~/testUtils/customRender";
import { PensionSummary } from "./PensionSummary";
import type { PensionSummaryProps } from "./PensionSummary";

vi.mock("react-router", () => ({
  Link: ({
    children,
    to,
    className,
  }: {
    children: React.ReactNode;
    to: string;
    className?: string;
  }) => (
    <a className={className} href={to}>
      {children}
    </a>
  ),
}));

const props: PensionSummaryProps = {
  totalValue: 96_000,
  potsCount: 1,
  monthlyTotal: 532,
  onAddPot: () => {},
};

const workings: PensionSummaryProps["workings"] = {
  totalValue: {
    kind: "sum",
    figureLabel: "total in your pots",
    parts: [{ labelKey: "p1", label: "Workplace", sign: "+", amount: 96_000 }],
    total: 96_000,
  },
  monthlyTotal: {
    kind: "sum",
    figureLabel: "going in each month",
    parts: [
      { labelKey: "emp", label: "you (5%)", sign: "+", amount: 332 },
      { labelKey: "empr", label: "your employer (3%)", sign: "+", amount: 200 },
    ],
    total: 532,
  },
};

describe("<PensionSummary />", () => {
  test("the saved pot total is the one hero and what goes in each month the one KPI", () => {
    const { container, getAllByRole, queryByText } = customRender(<PensionSummary {...props} />);
    const heroes = container.querySelectorAll("[data-tone='hero']");
    expect(heroes).toHaveLength(1);
    expect(heroes[0]?.textContent).toContain("Total in your pots");
    expect(heroes[0]?.textContent).toContain("£96,000");
    expect(heroes[0]?.textContent).not.toMatch(/estimate/i);
    const cards = Array.from(container.querySelectorAll("[data-density='compact'] > *")).map(
      (card) => card.textContent ?? "",
    );
    expect(cards).toHaveLength(1);
    expect(cards[0]).toContain("Going in each month");
    expect(queryByText("Income at retirement")).toBeNull();
    expect(queryByText("Retirement age")).toBeNull();
    expect(queryByText("Estimate")).toBeNull();
    expect(getAllByRole("group").length).toBeGreaterThan(0);
    // Hero plus one KPI: two figures, none in a caption.
    expectPageRules(container, { maxFigures: 2 });
  });

  test("captions carry no figures", () => {
    const { getByText } = customRender(<PensionSummary {...props} />);
    expect(getByText("You and your employer").textContent).not.toMatch(/£|%|\d/);
  });

  test("with no pots, the hero is a prompt with one action, never zero", () => {
    const onAddPot = vi.fn();
    const { container, getByRole, queryByText } = customRender(
      <PensionSummary {...props} onAddPot={onAddPot} potsCount={0} totalValue={0} />,
    );
    expect(container.querySelectorAll("[data-tone='hero']")).toHaveLength(0);
    expect(queryByText("£0")).toBeNull();
    fireEvent.click(getByRole("button", { name: "Add pension pot" }));
    expect(onAddPot).toHaveBeenCalled();
  });

  test("rates that are not set make the monthly total one prompt for the rates, never 5% and 3%", () => {
    const { getByText, queryByText } = customRender(
      <PensionSummary {...props} monthlyTotal={null} ratesNotSet />,
    );
    expect(getByText("Add your contribution rates to see what goes in each month")).toBeDefined();
    expect(getByText("Add your rates").getAttribute("href")).toBe("/app/pension#pension-details");
    expect(queryByText(/Assumed/)).toBeNull();
    expect(queryByText("£0")).toBeNull();
  });

  test("chosen rates read as chosen, with no assumed caption", () => {
    const { getByText, queryByText } = customRender(<PensionSummary {...props} />);
    expect(getByText("You and your employer")).toBeDefined();
    expect(queryByText(/Assumed/)).toBeNull();
  });

  test("an unknown monthly total becomes one prompt", () => {
    const { getByText, queryByText } = customRender(
      <PensionSummary {...props} monthlyTotal={null} />,
    );
    expect(getByText("Add your salary to see what goes in each month")).toBeDefined();
    expect(queryByText("Going in each month")).toBeNull();
  });

  test("wires FigureWorking on Total in your pots and Going in each month", () => {
    const { getByRole } = customRender(<PensionSummary {...props} workings={workings} />);
    expect(getByRole("button", { name: "How total in your pots is worked out" })).toBeDefined();
    expect(getByRole("button", { name: "How going in each month is worked out" })).toBeDefined();
  });

  test("names no group around the summary with fewer than two workings", () => {
    const { getByRole, queryByRole } = customRender(
      <PensionSummary {...props} workings={{ totalValue: workings?.totalValue }} />,
    );
    expect(getByRole("button", { name: "How total in your pots is worked out" }).tabIndex).toBe(0);
    expect(queryByRole("group", { name: "How your pension figures are worked out" })).toBeNull();
    expect(queryByRole("toolbar")).toBeNull();
  });

  test("the two workings are one Tab stop, and the arrow keys move between them", async () => {
    const user = userEvent.setup();
    const { getByRole } = customRender(
      <>
        <PensionSummary {...props} workings={workings} />
        <button type="button">After</button>
      </>,
    );
    const total = getByRole("button", { name: "How total in your pots is worked out" });
    const goingIn = getByRole("button", { name: "How going in each month is worked out" });
    const group = getByRole("group", { name: "How your pension figures are worked out" });
    expect(group.contains(total) && group.contains(goingIn)).toBe(true);

    await user.tab();
    expect(document.activeElement).toBe(total);
    await user.tab();
    // One hop past both workings: the next stop is after the summary.
    expect(document.activeElement).toBe(getByRole("button", { name: "After" }));
    await user.tab({ shift: true });
    expect(document.activeElement).toBe(total);
    await user.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(goingIn);
    await user.keyboard("{Enter}");
    expect((await screen.findByRole("dialog")).textContent).toContain("£332 you (5%)");
  });
});

import { HOME_ARRANGE } from "@flump/copy/homeArrange";
import { exampleHomeCharts } from "@flump/finance-engine/home-charts-example";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { withRootLoader } from "~/test/rootLoaderRouter";
import { EXTRA_CARD_VIEWS } from "../../homeExtraCardsTestData";
import { AddToHomePanel } from "./AddToHomePanel";
import type { AddableCharts, AddToHomePanelProps } from "./AddToHomePanel";

const charts: AddableCharts = {
  load: { chartData: exampleHomeCharts(), canCustomise: true },
  onHome: ["pie"],
  canAdd: () => true,
  isFull: false,
};

const show = (props: Partial<AddToHomePanelProps> = {}) => {
  const on = { onCard: vi.fn(), onChart: vi.fn(), onOpenChange: vi.fn() };
  render(
    <AddToHomePanel
      cards={[
        { key: "debt", hasFigures: true, figure: { figure: "£1,200", badge: null } },
        { key: "savings", hasFigures: true, figure: { figure: "£1,200", badge: null } },
        { key: "pension", hasFigures: false, figure: null },
      ]}
      charts={charts}
      extras={{ cards: EXTRA_CARD_VIEWS, hasFailed: false }}
      layout={["debt", "pension", "leftOver"]}
      open
      returnFocusTo={() => null}
      {...on}
      {...props}
    />,
    { wrapper: withRootLoader({ features: ["homeCharts", "plus"] }) },
  );
  return on;
};
const button = (name: RegExp | string) => screen.getByRole("button", { name });

describe("AddToHomePanel", () => {
  it("lists every card and chart, and which are on Home", () => {
    const { onCard } = show();
    expect(button(/^Cards and loans/).getAttribute("aria-pressed")).toBe("true");
    const savings = button(/^Savings.*£1,200/);
    expect(savings.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(savings);
    expect(onCard).toHaveBeenCalledWith({ key: "savings", isOnHome: false });
    expect(button(/^Pie/).textContent).toContain("On Home");
    expect(button(/^Line/).textContent).not.toContain("On Home");
  });

  it("says a chosen card with nothing in it shows once there are figures", () => {
    show();
    expect(button(/^Pension(?! path)/).textContent).toContain(
      "This shows on Home once you add figures",
    );
  });

  it("offers each added card with the person's own figure, and one for each account", () => {
    const { onCard } = show();
    const leftOver = button(/^Left over/);
    expect(leftOver.textContent).toContain("£172");
    expect(leftOver.getAttribute("aria-pressed")).toBe("true");
    expect(button(/^Tax pot/).textContent).toContain("Unverified estimate");
    fireEvent.click(button(/^Bills ahead/));
    expect(onCard).toHaveBeenCalledWith({ key: "billsAhead", isOnHome: false });
    expect(screen.getByRole("heading", { name: "One account" })).toBeDefined();
    fireEvent.click(button(/^Easy access.*£4,280/));
    expect(onCard).toHaveBeenLastCalledWith({ key: "account:easy", isOnHome: false });
  });

  it("can take off an added card that has nothing to show yet", () => {
    show({ extras: { cards: [], hasFailed: false }, layout: ["goals"] });
    expect(button(/^Savings goals/).textContent).toContain("This shows on Home once you add");
  });

  it("says when the added cards are on their way, or could not be loaded", () => {
    show({ extras: { cards: null, hasFailed: false } });
    expect(screen.getByRole("status").textContent).toBe(HOME_ARRANGE.loadingCards);
    cleanup();
    show({ extras: { cards: null, hasFailed: true } });
    expect(screen.getByText(HOME_ARRANGE.cardsNotLoaded)).toBeDefined();
    expect(button(/^Cards and loans/)).toBeDefined();
  });

  it("shows one area at a time", () => {
    show();
    fireEvent.click(button("Debt and borrowing"));
    expect(button(/^Cards and loans/)).toBeDefined();
    expect(button(/^Debt countdown/)).toBeDefined();
    expect(screen.queryByRole("button", { name: /^(Pie|Pension)/ })).toBeNull();
    fireEvent.click(button("Tax and work"));
    expect(button(/^Tax pot/)).toBeDefined();
    expect(screen.queryByRole("button", { name: /^Cards and loans/ })).toBeNull();
  });

  it("leaves out a chart whose area is closed to the person", () => {
    const chartData = exampleHomeCharts({ closed: ["debtPath", "homePath"] });
    show({ charts: { ...charts, load: { ...charts.load, chartData } } });
    expect(screen.queryByRole("button", { name: /^Debt countdown/ })).toBeNull();
    fireEvent.click(button("Debt and borrowing"));
    expect(screen.queryByRole("heading", { name: "Charts" })).toBeNull();
  });

  it("offers a chart to add again, as Home can hold two of a kind", () => {
    const { onChart } = show();
    fireEvent.click(button(/^Pie/));
    expect(onChart).toHaveBeenCalledWith("pie");
  });

  it("without Flump Plus says so, and adds back only a chart that is free", () => {
    show({
      charts: {
        ...charts,
        load: { ...charts.load, canCustomise: false },
        canAdd: (type) => type === "blocks",
      },
    });
    expect(screen.getByTestId("plus-prompt").textContent).toContain(
      "Adding a chart or changing what one shows is part of Flump Plus.",
    );
    expect(button(/^Blocks/)).toBeDefined();
    expect(screen.queryByRole("button", { name: /^Line/ })).toBeNull();
    expect(screen.getByTestId("add-chart-line")).toBeDefined();
  });

  it("offers no more charts once Home is full", () => {
    show({ charts: { ...charts, isFull: true } });
    expect(screen.getByText(/Home holds up to 12 charts/)).toBeDefined();
    expect(screen.queryByRole("button", { name: /^Line/ })).toBeNull();
  });

  it("lists the cards alone while the charts are closed", () => {
    show({ charts: null, extras: { cards: [], hasFailed: false } });
    expect(screen.queryByRole("heading", { name: "Charts" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Tax and work" })).toBeNull();
  });
});

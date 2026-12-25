import { newHomeChart } from "@flump/api-contract";
import { exampleHomeCharts } from "@flump/finance-engine/home-charts-example";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { withRootLoader } from "~/test/rootLoaderRouter";
import type { HomeState } from "../../homeActions";
import { EXTRA_CARD_VIEWS } from "../../homeExtraCardsTestData";
import { HomePanels } from "./HomePanels";
import type { HomePanel } from "./HomePanels";

const homeFor = (canCustomise: boolean): HomeState => ({
  choices: {
    dashboardWidgets: ["debt"],
    dashboardWidgetOrder: [],
    homeCharts: null,
    homeDefaultCharts: ["blocks"],
    homeLayout: null,
  },
  sections: ["debt"],
  layout: [{ key: "debt" }],
  shown: [],
  charts: [],
  extras: [],
  load: { chartData: exampleHomeCharts(), canCustomise },
});

const show = (panel: HomePanel, canCustomise = true) => {
  const on = { onAction: vi.fn(async () => true), onPanel: vi.fn() };
  render(
    <HomePanels
      cards={[{ key: "debt", hasFigures: true, figure: { figure: "£1,200", badge: null } }]}
      extras={{ cards: EXTRA_CARD_VIEWS, hasFailed: false }}
      home={homeFor(canCustomise)}
      panel={panel}
      returnFocusTo={() => null}
      {...on}
    />,
    { wrapper: withRootLoader({ features: ["homeCharts", "plus"] }) },
  );
  return on;
};

describe("HomePanels", () => {
  it("opens a picked chart's choices for someone with Flump Plus", () => {
    const { onPanel, onAction } = show({ kind: "add" });
    fireEvent.click(screen.getByRole("button", { name: /^Line/ }));
    expect(onPanel).toHaveBeenCalledWith({
      kind: "edit",
      chart: expect.objectContaining({ type: "line" }),
      isNew: true,
    });
    expect(onAction).not.toHaveBeenCalled();
  });

  it("adds a free chart back as it was without Flump Plus", () => {
    const { onAction } = show({ kind: "add" }, false);
    fireEvent.click(screen.getByRole("button", { name: /^Pie/ }));
    expect(onAction).toHaveBeenCalledWith({
      type: "saveChart",
      chart: newHomeChart("pie", "pie"),
    });
  });

  it("takes a card on Home off from the list", () => {
    const { onAction } = show({ kind: "add" });
    fireEvent.click(screen.getByRole("button", { name: /^Cards and loans/ }));
    expect(onAction).toHaveBeenCalledWith({ type: "takeOff", key: "debt" });
  });

  it("adds a card from the list", () => {
    const { onAction } = show({ kind: "add" });
    fireEvent.click(screen.getByRole("button", { name: /^Tax pot/ }));
    expect(onAction).toHaveBeenCalledWith({ type: "addCard", key: "taxPot" });
  });

  it("shows nothing until one is opened", () => {
    show(null);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

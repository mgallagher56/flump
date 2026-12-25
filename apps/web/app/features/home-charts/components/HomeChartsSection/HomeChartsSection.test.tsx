import { newHomeChart } from "@flump/api-contract";
import type { HomeChartsChange } from "@flump/api-contract";
import { exampleHomeCharts } from "@flump/finance-engine/home-charts-example";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { withRootLoader } from "~/test/rootLoaderRouter";
import { HomeChartsSection } from "./HomeChartsSection";
import type { HomeChartsSectionProps } from "./HomeChartsSection";

const example = exampleHomeCharts();
const onSave = vi.fn<(change: HomeChartsChange) => Promise<void>>();

const show = (props: Partial<HomeChartsSectionProps> = {}) =>
  render(
    <HomeChartsSection
      canCustomise
      data={example}
      pageHasNotice={false}
      saved={{ homeCharts: null, homeDefaultCharts: null }}
      onSave={onSave}
      {...props}
    />,
    { wrapper: withRootLoader({ features: ["homeCharts", "plus"] }) },
  );

const cardIds = () =>
  within(screen.getByTestId("home-charts"))
    .getAllByRole("listitem")
    .map(({ id }) => id)
    .filter((id) => id.startsWith("home-chart-"));

const choose = async (user: ReturnType<typeof userEvent.setup>, chart: string, item: string) => {
  await user.click(screen.getByTestId(`home-chart-${chart}-options`));
  await user.click(await screen.findByRole("menuitem", { name: item }));
};

describe("HomeChartsSection", () => {
  beforeEach(() => {
    onSave.mockReset().mockResolvedValue();
  });

  it("starts with the three free charts, each titled by what it shows", () => {
    show();
    expect(cardIds()).toEqual(["home-chart-pie", "home-chart-blocks", "home-chart-datesAhead"]);
    expect(
      screen.getByRole("figure", { name: "Housing takes 33% of your monthly money in" }),
    ).toBeDefined();
  });

  it("shows no default chart with nothing to draw, and no section when none has", () => {
    show({ data: exampleHomeCharts({ budgetEntries: [] }) });
    expect(cardIds()).not.toContain("home-chart-pie");
  });

  it("is not there for someone with no figures at all", () => {
    show({ data: exampleHomeCharts({ budgetEntries: [], accounts: [], accountDetails: [] }) });
    expect(screen.queryByTestId("home-charts")).toBeNull();
  });

  it("moves a chart, says where it went, and keeps focus on its menu", async () => {
    const user = userEvent.setup();
    show({ canCustomise: false });
    await choose(user, "pie", "Move down");
    expect(onSave).toHaveBeenCalledWith({ homeDefaultCharts: ["blocks", "pie", "datesAhead"] });
    expect(screen.getByText("Pie is now 2 of 3")).toBeDefined();
    await waitFor(() => expect(document.activeElement?.id).toBe("home-chart-pie-options"));
  });

  it("keeps a default chart that is waiting for figures when another is taken off", async () => {
    const user = userEvent.setup();
    show({ canCustomise: false, data: exampleHomeCharts({ budgetEntries: [] }) });
    await choose(user, "blocks", "Take off Home");
    expect(onSave).toHaveBeenCalledWith({ homeDefaultCharts: ["datesAhead", "pie"] });
  });

  it("saves the free list while someone with Flump Plus only moves or takes off a default", async () => {
    const user = userEvent.setup();
    show({ data: exampleHomeCharts({ budgetEntries: [] }) });
    await choose(user, "blocks", "Take off Home");
    expect(onSave).toHaveBeenCalledWith({ homeDefaultCharts: ["datesAhead", "pie"] });
    expect(screen.getByText("Blocks is off Home. 1 chart is left.")).toBeDefined();
  });

  it("keeps a chart from a newer version when the list is changed", async () => {
    const user = userEvent.setup();
    const later = { id: "z", type: "later" };
    const [bar, pie] = [newHomeChart("bar", "b"), newHomeChart("pie", "p")];
    show({ saved: { homeCharts: [bar, later, pie] } });
    await choose(user, "p", "Take off Home");
    expect(onSave).toHaveBeenCalledWith({ homeCharts: [bar, later] });
  });

  it("stays, with a way back, once the only default with figures is taken off", async () => {
    const user = userEvent.setup();
    const data = exampleHomeCharts({ budgetEntries: [] });
    show({ canCustomise: false, data, saved: { homeDefaultCharts: ["pie"] } });
    expect(screen.getByText("You have taken every chart off Home.")).toBeDefined();
    await user.click(screen.getByRole("button", { name: "Bring back the charts" }));
    expect(onSave).toHaveBeenCalledWith({ homeDefaultCharts: null });
    await waitFor(() => expect(document.activeElement?.id).toBe("home-charts-title"));
  });

  it("gives focus back to the card whose menu opened the picker", async () => {
    const user = userEvent.setup();
    show({ canCustomise: false });
    await choose(user, "blocks", "Change this chart");
    await screen.findByRole("dialog", { name: "Add a chart" });
    await user.keyboard("{Escape}");
    await waitFor(() => expect(document.activeElement?.id).toBe("home-chart-blocks-options"));
  });

  it("does not offer a default chart that has nothing to draw yet", async () => {
    const user = userEvent.setup();
    show({ canCustomise: false, data: exampleHomeCharts({ budgetEntries: [] }) });
    await user.click(screen.getByTestId("home-charts-add"));
    const panel = await screen.findByRole("dialog", { name: "Add a chart" });
    expect(within(panel).queryByRole("button", { name: /^Pie/ })).toBeNull();
  });

  it("puts the chart back and says so when a save fails", async () => {
    const user = userEvent.setup();
    onSave.mockRejectedValue(new Error("offline"));
    show();
    await choose(user, "pie", "Take off Home");
    expect(await screen.findByText(/We could not save your charts/)).toBeDefined();
    expect(cardIds()).toContain("home-chart-pie");
  });

  it("brings the charts back once every one was taken off", async () => {
    const user = userEvent.setup();
    show({ saved: { homeCharts: [], homeDefaultCharts: null } });
    expect(screen.getByText("You have taken every chart off Home.")).toBeDefined();
    await user.click(screen.getByRole("button", { name: "Bring back the charts" }));
    expect(onSave).toHaveBeenCalledWith({ homeCharts: null, homeDefaultCharts: null });
  });

  it("adds a chart with the data the person picked", async () => {
    const user = userEvent.setup();
    show();
    await user.click(screen.getByTestId("home-charts-add"));
    await user.click(await screen.findByRole("button", { name: /^Own and owe/ }));
    const editor = await screen.findByRole("dialog", { name: "Own and owe" });
    await user.click(within(editor).getByRole("checkbox", { name: "Property" }));
    await user.click(within(editor).getByRole("button", { name: "Pick single accounts" }));
    await user.click(within(editor).getByRole("checkbox", { name: "Car loan" }));
    await user.click(within(editor).getByRole("radio", { name: "6 months" }));
    await user.click(within(editor).getByRole("button", { name: "Add to Home" }));
    const [{ homeCharts } = {}] = onSave.mock.calls[0] ?? [];
    expect(homeCharts).toHaveLength(4);
    expect(homeCharts?.at(-1)).toMatchObject({
      type: "ownAndOwe",
      leftOut: ["mortgages", "loan"],
      months: 6,
    });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("keeps the panel open with the choices when a change cannot be saved", async () => {
    const user = userEvent.setup();
    onSave.mockRejectedValue(new Error("offline"));
    show();
    await choose(user, "pie", "Change this chart");
    const editor = await screen.findByRole("dialog", { name: "Pie" });
    await user.click(within(editor).getByRole("radio", { name: "Your accounts" }));
    await user.click(within(editor).getByRole("button", { name: "Save chart" }));
    expect(await within(editor).findByText(/We could not save your charts/)).toBeDefined();
    expect(
      within(editor).getByRole<HTMLInputElement>("radio", { name: "Your accounts" }).checked,
    ).toBe(true);
  });

  it("shows a table in place of the drawing when asked to", () => {
    show({
      saved: {
        homeCharts: [
          {
            id: "mine",
            type: "bar",
            source: "pay",
            leftOut: [],
            months: 6,
            view: "table",
            width: "half",
          },
        ],
      },
    });
    expect(
      screen.getByRole("table", { name: "Take-home pay of £2,469 in December" }),
    ).toBeDefined();
  });

  it("without Flump Plus opens the picker with a note, and adds back only a free chart", async () => {
    const user = userEvent.setup();
    show({ canCustomise: false, saved: { homeDefaultCharts: ["blocks"] } });
    await choose(user, "blocks", "Change this chart");
    const panel = await screen.findByRole("dialog", { name: "Add a chart" });
    expect(within(panel).getByTestId("plus-prompt").textContent).toContain(
      "Adding a chart or changing what one shows is part of Flump Plus.",
    );
    expect(within(panel).queryByRole("button", { name: /^Line/ })).toBeNull();
    await user.click(within(panel).getByRole("button", { name: /^Pie/ }));
    expect(onSave).toHaveBeenCalledWith({ homeDefaultCharts: ["blocks", "pie"] });
  });

  it("offers no more charts once Home is full", async () => {
    const user = userEvent.setup();
    const homeCharts = Array.from({ length: 12 }, (_, i) => ({
      id: `c${i}`,
      type: "pie",
      source: "budget",
      leftOut: [],
      months: null,
      view: "chart",
      width: "half",
    }));
    show({ saved: { homeCharts } });
    await user.click(screen.getByTestId("home-charts-add"));
    const panel = await screen.findByRole("dialog", { name: "Add a chart" });
    expect(within(panel).getByText(/Home holds up to 12 charts/)).toBeDefined();
    expect(within(panel).queryByRole("button", { name: /^Line/ })).toBeNull();
  });

  it("carries the estimate notice only when a chart needs it and the page has none", () => {
    const saved = {
      homeCharts: [
        {
          id: "tax",
          type: "taxSteps",
          source: "thisYear",
          leftOut: [],
          months: null,
          view: "chart",
          width: "half",
        },
      ],
    };
    const { unmount } = show({ saved });
    expect(screen.getByText(/Guidance, not advice/)).toBeDefined();
    unmount();
    show({ saved, pageHasNotice: true });
    expect(screen.queryByText(/Guidance, not advice/)).toBeNull();
  });
});

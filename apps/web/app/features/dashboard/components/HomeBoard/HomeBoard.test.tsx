import { HomeChart as SavedChart, newHomeChart } from "@flump/api-contract";
import type { HomeChoicesChange } from "@flump/copy/homeActions";
import type { HomeChartData } from "@flump/finance-engine/home-charts";
import { exampleHomeCharts } from "@flump/finance-engine/home-charts-example";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import type { FC } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { withRootLoader } from "~/test/rootLoaderRouter";
import { homeBoardParts } from "../../homeBoardParts";
import { EXTRA_CARD_VIEWS, extraCardView } from "../../homeExtraCardsTestData";
import type { HomeChoices } from "../../useHomeChoices";
import { HomeBoard } from "./HomeBoard";
import type { HomeBoardProps } from "./HomeBoard";

const answer = vi.fn<typeof fetch>();
const onSave = vi.fn<(change: HomeChoicesChange) => Promise<void>>();

const nothingSaved: HomeChoices = {
  dashboardWidgets: ["debt", "savings"],
  dashboardWidgetOrder: [],
  homeCharts: null,
  homeDefaultCharts: null,
  homeLayout: null,
};
const places = (["pie", "blocks", "datesAhead"] as const).map((id) => ({
  id,
  width: id === "datesAhead" ? ("full" as const) : ("half" as const),
  isShown: true,
}));

interface Options {
  saved?: Partial<HomeChoices>;
  data?: HomeChartData;
  canCustomise?: boolean;
  props?: Partial<HomeBoardProps>;
}

const Board: FC<{ props: Partial<HomeBoardProps> | undefined; saved: HomeChoices }> = ({
  props,
  saved: first,
}) => {
  const [isArranging, setIsArranging] = useState(false);
  const [saved, setSaved] = useState(first);
  return (
    <>
      <button type="button" onClick={() => setIsArranging(true)}>
        Change this page
      </button>
      <HomeBoard
        accountsOpen
        basis=""
        cards={[
          { key: "debt", card: <p>Debt card</p>, showsEstimate: false },
          { key: "savings", card: <p>Savings card</p>, showsEstimate: false },
          { key: "pension", card: null, showsEstimate: false },
        ]}
        charts={{ places }}
        isArranging={isArranging}
        parts={homeBoardParts}
        saved={saved}
        onArranging={setIsArranging}
        onSave={async (change) => {
          await onSave(change);
          setSaved((was) => ({ ...was, ...change }));
        }}
        {...props}
      >
        <p>Net worth</p>
      </HomeBoard>
    </>
  );
};

const show = async ({ saved, data, canCustomise = true, props }: Options = {}) => {
  answer.mockImplementation(async (path) =>
    path === "/app/home-cards"
      ? Response.json({ cards: EXTRA_CARD_VIEWS })
      : Response.json({ chartData: data ?? exampleHomeCharts(), canCustomise }),
  );
  render(<Board props={props} saved={{ ...nothingSaved, ...saved }} />, {
    wrapper: withRootLoader({ features: ["homeCharts", "plus"] }),
  });
  await waitFor(() => expect(answer).toHaveBeenCalled());
  await screen.findAllByTestId(/^home-chart-.*-options$/);
  return userEvent.setup();
};

// Read from the page itself, as an open panel hides the rest from the roles.
const drawn = () =>
  [...document.querySelectorAll<HTMLElement>("[data-home-item]")].map(
    ({ dataset }) => dataset["homeItem"],
  );
const lastSaved = () => onSave.mock.lastCall?.[0];
const change = async () => {
  fireEvent.click(screen.getByRole("button", { name: "Change this page" }));
  await screen.findByRole("region", { name: "Changing this page" });
};
const openList = async (user: ReturnType<typeof userEvent.setup>) => {
  await change();
  await user.click(screen.getByRole("button", { name: "Add a card or chart" }));
  return within(await screen.findByRole("dialog", { name: "Add a card or chart" }));
};
const chooseOnChart = async (
  user: ReturnType<typeof userEvent.setup>,
  chart: string,
  item: string,
) => {
  await user.click(await screen.findByTestId(`home-chart-${chart}-options`));
  await user.click(await screen.findByRole("menuitem", { name: item }));
};

describe("HomeBoard", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", answer);
    onSave.mockReset().mockResolvedValue();
  });
  afterEach(() => {
    answer.mockReset();
    vi.unstubAllGlobals();
  });

  it("mixes cards and charts in the saved order, each chart titled by what it shows", async () => {
    await show({
      saved: {
        dashboardWidgetOrder: ["savings", "debt"],
        homeLayout: ["chart:pie", "savings", "chart:blocks", "debt"].map((key) => ({ key })),
      },
    });
    expect(drawn()).toEqual(["chart:pie", "savings", "chart:blocks", "debt", "chart:datesAhead"]);
    expect(
      await screen.findByRole("figure", { name: "Housing takes 33% of your monthly money in" }),
    ).toBeDefined();
    expect(answer.mock.calls[0]?.[0]).toBe("/app/home-charts");
  });

  it("keeps each chart's place while its figures are on their way", () => {
    answer.mockReturnValue(Promise.withResolvers<Response>().promise);
    render(<Board props={undefined} saved={nothingSaved} />, { wrapper: withRootLoader({}) });
    expect(drawn()).toEqual(["debt", "savings", "chart:pie", "chart:blocks", "chart:datesAhead"]);
    // Nothing can be changed until everything that could be is here.
    fireEvent.click(screen.getByRole("button", { name: "Change this page" }));
    expect(screen.queryByRole("region", { name: "Changing this page" })).toBeNull();
  });

  it("says so when the charts cannot be loaded, and the cards can still be moved", async () => {
    answer.mockResolvedValue(new Response(null, { status: 503 }));
    render(<Board props={undefined} saved={nothingSaved} />, { wrapper: withRootLoader({}) });
    expect(await screen.findByText(/We could not load your charts/)).toBeDefined();
    expect(drawn()).toEqual(["debt", "savings"]);
    await change();
    expect(screen.getByRole("button", { name: "Move Savings" })).toBeDefined();
  });

  it("asks for no charts while they are not open to this person", () => {
    render(<Board props={{ charts: null }} saved={nothingSaved} />, {
      wrapper: withRootLoader({}),
    });
    expect(drawn()).toEqual(["debt", "savings"]);
    expect(answer).not.toHaveBeenCalled();
  });

  it("moves a chart in among the cards, says where it went and keeps focus on its handle", async () => {
    const user = await show({ canCustomise: false });
    await change();
    await user.click(screen.getByRole("button", { name: "Move Pie" }));
    await user.click(await screen.findByRole("menuitem", { name: "Move to the top" }));
    expect(drawn()[0]).toBe("chart:pie");
    expect(lastSaved()?.homeLayout?.[0]).toEqual({ key: "chart:pie" });
    expect(screen.getByText("Pie is now 1 of 5.")).toBeDefined();
    await waitFor(() => expect(document.activeElement?.id).toBe("home-move-chart:pie"));
  });

  it("puts each chart's own menu away while the page is changed, and brings it back", async () => {
    const user = await show();
    await change();
    expect(screen.queryAllByTestId(/^home-chart-.*-options$/)).toEqual([]);
    await user.click(screen.getByRole("button", { name: "Done" }));
    expect(screen.getAllByTestId(/^home-chart-.*-options$/)).toHaveLength(3);
  });

  it("draws the added cards in the order they were saved, and reads no others", async () => {
    await show({
      saved: { homeLayout: ["billsAhead", "debt", "account:easy"].map((key) => ({ key })) },
      props: { extraCards: [extraCardView("billsAhead"), extraCardView("account")] },
    });
    expect(drawn().slice(0, 3)).toEqual(["billsAhead", "debt", "account:easy"]);
    expect(screen.getByRole("heading", { name: "Easy access" })).toBeDefined();
    expect(answer).not.toHaveBeenCalledWith("/app/home-cards", expect.anything());
  });

  it("adds a card from the list, and draws it straight away with its own figure", async () => {
    const user = await show();
    const list = await openList(user);
    await user.click(await list.findByRole("button", { name: /^Bills ahead.*£612/ }));
    expect(lastSaved()?.homeLayout?.at(-1)).toEqual({ key: "billsAhead" });
    await waitFor(() => expect(drawn().at(-1)).toBe("billsAhead"));
    await user.click(list.getByRole("button", { name: /^Bills ahead/ }));
    await waitFor(() => expect(drawn()).not.toContain("billsAhead"));
  });

  it("carries the estimate notice while an added card shows an estimate", async () => {
    await show({
      saved: { homeLayout: [{ key: "breathingRoom" }] },
      props: { charts: { places: [] }, extraCards: [extraCardView("breathingRoom")] },
    });
    expect(screen.getByText(/Guidance, not advice/)).toBeDefined();
  });

  it("takes a chart off from its own menu, and brings it back from the list", async () => {
    const user = await show({ canCustomise: false });
    await chooseOnChart(user, "blocks", "Take off Home");
    expect(lastSaved()?.homeDefaultCharts).toEqual(["pie", "datesAhead"]);
    expect(drawn()).not.toContain("chart:blocks");
    const list = await openList(user);
    await user.click(list.getByRole("button", { name: /^Blocks/ }));
    expect(lastSaved()?.homeDefaultCharts).toEqual(["pie", "datesAhead", "blocks"]);
    await waitFor(() => expect(drawn().at(-1)).toBe("chart:blocks"));
  });

  it("puts a chart back and says so when a change cannot be saved", async () => {
    const user = await show();
    onSave.mockRejectedValue(new Error("offline"));
    await chooseOnChart(user, "pie", "Take off Home");
    expect(await screen.findByText(/We could not save that change/)).toBeDefined();
    expect(drawn()).toContain("chart:pie");
  });

  it("lets only someone with Flump Plus change a chart's width, and anyone a card's", async () => {
    const user = await show({ canCustomise: false });
    await change();
    expect(screen.queryByRole("button", { name: "Make Pie wider" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Make Savings wider" }));
    expect(lastSaved()?.homeLayout).toContainEqual({ key: "savings", width: "full" });
    expect(await screen.findByRole("button", { name: "Make Savings narrower" })).toBeDefined();
  });

  it("adds a chart with the data the person picked, at the end of the page", async () => {
    const user = await show();
    const list = await openList(user);
    await user.click(list.getByRole("button", { name: /^Own and owe/ }));
    const editor = within(await screen.findByRole("dialog", { name: "Own and owe" }));
    await user.click(editor.getByRole("checkbox", { name: "Property" }));
    await user.click(editor.getByRole("radio", { name: "6 months" }));
    await user.click(editor.getByRole("button", { name: "Add to Home" }));
    const added = SavedChart.parse(lastSaved()?.homeCharts?.at(-1));
    expect(added).toMatchObject({ type: "ownAndOwe", leftOut: ["mortgages"], months: 6 });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(drawn().at(-1)).toBe(`chart:${added.id}`);
  });

  it("keeps a chart's choices open when a change to it cannot be saved", async () => {
    const user = await show();
    onSave.mockRejectedValue(new Error("offline"));
    await chooseOnChart(user, "pie", "Change this chart");
    const editor = within(await screen.findByRole("dialog", { name: "Pie" }));
    await user.click(editor.getByRole("radio", { name: "Your accounts" }));
    await user.click(editor.getByRole("button", { name: "Save chart" }));
    expect(await editor.findByText(/We could not save/)).toBeDefined();
    expect(editor.getByRole<HTMLInputElement>("radio", { name: "Your accounts" }).checked).toBe(
      true,
    );
  });

  it("gives focus back to the chart whose menu opened the list", async () => {
    const user = await show({ canCustomise: false });
    await chooseOnChart(user, "blocks", "Change this chart");
    await screen.findByRole("dialog", { name: "Add a card or chart" });
    await user.keyboard("{Escape}");
    await waitFor(() => expect(document.activeElement?.id).toBe("home-chart-blocks-options"));
  });

  it("carries one estimate notice when a chart needs it, and none when nothing does", async () => {
    await show({
      saved: { homeCharts: [newHomeChart("taxSteps", "tax")] },
      props: { charts: { places: [{ id: "tax", width: "half", isShown: true }] } },
    });
    expect(await screen.findByText(/Guidance, not advice/)).toBeDefined();
  });

  it("shows no default chart with nothing to draw, and still keeps it for later", async () => {
    const user = await show({
      canCustomise: false,
      data: exampleHomeCharts({ budgetEntries: [] }),
      props: { charts: { places: places.map((at) => ({ ...at, isShown: at.id !== "pie" })) } },
    });
    expect(drawn()).toEqual(["debt", "savings", "chart:blocks", "chart:datesAhead"]);
    await chooseOnChart(user, "blocks", "Take off Home");
    expect(lastSaved()?.homeDefaultCharts).toEqual(["pie", "datesAhead"]);
  });
});

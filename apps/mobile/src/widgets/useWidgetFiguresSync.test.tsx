import { act, render, waitFor } from "@testing-library/react-native";
import { SessionProvider } from "../auth/SessionProvider";
import { ApiProvider } from "../data/ApiProvider";
import { fakeApi, testQueryClient } from "../data/fakeApi";
import type { FakeRoute } from "../data/fakeApi";
import { queryKeys } from "../data/queryKeys";
import { household, NOW, routes } from "../features/check-in/checkInTestData";
import { fakeApp } from "../testing/fakeAppSession";
import { fakeWidgetFigures } from "../testing/fakeWidgetFigures";
import type { WidgetChoices, WidgetDay, WidgetMoney } from "./figureContent";
import { useWidgetFiguresOn, useWidgetFiguresSync } from "./useWidgetFiguresSync";

function Reader() {
  useWidgetFiguresSync(NOW);
  return null;
}
function Bridge() {
  return useWidgetFiguresOn() ? <Reader /> : null;
}

const BUDGET = [
  { name: "Salary", type: "income", amount: 2500, category: "Salary" },
  { name: "Rent", type: "expense", amount: 1200, category: "Housing" },
] as const;

async function show(
  choices: Partial<WidgetChoices>,
  {
    overrides = {},
    hide = "off",
    before,
    day,
    readOn,
  }: {
    overrides?: Record<string, FakeRoute>;
    hide?: string;
    /** Figures already on the widgets. */
    before?: WidgetMoney;
    /** The check-in date and buttons Overview already has. */
    day?: WidgetDay;
    /** The accounts were read on this day, from the copy kept for reading offline. */
    readOn?: string;
  } = {},
) {
  const widgets = await fakeWidgetFigures(choices, hide);
  if (day) {
    widgets.figures.setDay(day);
  }
  if (before) {
    widgets.figures.setMoney(before);
    expect(widgets.shown.get("oneFigure")?.value).toBe("About 4.5 months");
  }
  const h = household(undefined, undefined, [...BUDGET]);
  const queryClient = testQueryClient();
  if (readOn) {
    queryClient.setQueryDefaults(queryKeys.accounts(), { staleTime: Number.POSITIVE_INFINITY });
    queryClient.setQueryData(queryKeys.accounts(), h.accounts, { updatedAt: Date.parse(readOn) });
  }
  const app = fakeApp({ status: "signedIn" }, { widgetFigures: widgets.figures });
  const api = fakeApi(routes(h, overrides));
  await render(
    <SessionProvider app={app.app}>
      <ApiProvider client={api.client} queryClient={queryClient}>
        <Bridge />
      </ApiProvider>
    </SessionProvider>,
  );
  return { ...widgets, api };
}

const SHOWN: WidgetMoney = {
  figures: {
    breathingRoom: { label: "Breathing room", value: "About 4.5 months" },
    netWorth: "none",
    leftOver: "none",
    owed: "none",
  },
  goals: [],
  timer: "none",
  updated: { figures: "19 Nov", goals: "19 Nov", timer: "19 Nov" },
};

const TIMER = {
  id: "00000000-0000-4000-8000-000000000001",
  startedAt: "2026-11-20T14:10:00.000Z",
  description: "Design",
  clientName: "Acme",
  hourlyRate: 40,
  workLogEntryId: null,
  createdAt: "2026-11-20T14:10:00.000Z",
  updatedAt: "2026-11-20T14:10:00.000Z",
};

describe("useWidgetFiguresSync (F4)", () => {
  it("off: reads nothing for the widgets", async () => {
    const { shown, api } = await show({});
    await waitFor(() => expect(api.calls.length).toBeGreaterThan(0));
    expect(shown.get("oneFigure")?.value).toBe("Off");
    expect(JSON.stringify(api.calls)).not.toMatch(/budget-entries|account-goals|work-timer/);
  });

  it("on: Home's own figures, dated, and Overview's rows and buttons", async () => {
    const { shown } = await show({ figures: true, oneFigure: "netWorth" });
    await waitFor(() => expect(shown.get("oneFigure")?.value).toMatch(/£[\d,]+$/));
    expect(shown.get("oneFigure")).toMatchObject({
      title: "Net worth",
      foot: expect.stringMatching(/^Not everything counted\. Updated \d+ \w+$/),
      personal: true,
    });
    expect(shown.get("overview")?.rows.map(({ label }) => label)).toEqual([
      "Breathing room",
      "Next check-in",
    ]);
    expect(shown.get("overview")?.actions).toHaveLength(2);
    expect(shown.get("savingsGoal")?.value).toBe("Not set");
  });

  it("a running timer keeps its client's name back until that is turned on", async () => {
    const overrides = { "GET /work-timer": () => ({ timer: TIMER }) };
    const h = household();
    const profile = { ...h.profile, enabledPages: ["accounts", "budget", "invoicing"] };
    const t = await show(
      { figures: true },
      { overrides: { ...overrides, "GET /user-profile": () => profile } },
    );
    await waitFor(() => expect(t.shown.get("workTimer")?.button).toBe("Stop"));
    expect(t.shown.get("workTimer")?.foot).toBe("Running from 20 Nov");
    await act(() => t.figures.choose({ clientName: true }));
    expect(t.shown.get("workTimer")?.foot).toBe("Acme, from 20 Nov");
  });

  it("Hide amounts on covers the figures at once; off reads them back", async () => {
    const t = await show({ figures: true, oneFigure: "netWorth" });
    await waitFor(() => expect(t.shown.get("oneFigure")?.value).toMatch(/£/));
    await act(async () => t.hideAmounts.set("on"));
    expect(t.shown.get("oneFigure")?.value).toBe("Hidden");
    expect(JSON.stringify([...t.shown.values()])).not.toMatch(/£/);
    await act(async () => t.hideAmounts.set("off"));
    await waitFor(() => expect(t.shown.get("oneFigure")?.value).toMatch(/£/));
  });

  it("the rollout flag closed blanks the widgets, and no figures are read", async () => {
    const t = await show(
      { figures: true },
      { overrides: { "GET /features": () => ({ features: ["budget"] }) }, before: SHOWN },
    );
    await waitFor(() => expect(t.shown.get("oneFigure")?.value).toBe("Off"));
    expect(t.figures.getState().choices.figures).toBe(true);
    expect(JSON.stringify(t.api.calls)).not.toContain("budget-entries");
  });

  it("figures are dated by the day they were read, not today", async () => {
    const t = await show({ figures: true, oneFigure: "netWorth" }, { readOn: "2026-11-14T12:00Z" });
    await waitFor(() => expect(t.shown.get("oneFigure")?.foot).toMatch(/Updated 14 Nov$/));
  });

  it("a check-in read that fails keeps the date Overview had, and one still loading adds nothing", async () => {
    const t = await show(
      { figures: true },
      {
        hide: "on",
        day: { nextCheckIn: "1 January", actions: [] },
        overrides: { "GET /accounts": () => Promise.reject(new Error("offline")) },
      },
    );
    await waitFor(() => expect(t.figures.getState().day?.actions).not.toEqual([]));
    expect(t.figures.getState().day?.nextCheckIn).toBe("1 January");
  });
});

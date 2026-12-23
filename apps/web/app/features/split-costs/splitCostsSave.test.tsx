import type { SplitGroupResponse } from "@flump/api-contract";
import {
  AddSplitCostRequest,
  AddSplitPaymentRequest,
  SplitPersonRequest,
} from "@flump/api-contract";
import { COST_CHANGED_MEANWHILE, SPLIT_REFUSED } from "@flump/copy/splitCosts";
import { ToastProvider } from "@repo/ui";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRoutesStub, data } from "react-router";
import type { ActionFunctionArgs } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

/** The real page, hook and reload rule. Only the server's answers are made up. */
vi.mock("react-router", async () => await vi.importActual("react-router"));
interface Sent {
  intent: string | undefined;
  id: string | undefined;
  version: string | undefined;
  payload: unknown;
}
const server = vi.hoisted(() => ({
  load: vi.fn<() => object>(),
  act: vi.fn<(sent: Sent) => object>(),
}));
vi.mock("./splitCosts.server", () => ({
  loadSplitGroup: async () => server.load(),
  splitCostsAction: async ({ request }: ActionFunctionArgs) => {
    const form = await request.formData();
    const read = (key: string) => form.get(key)?.toString();
    return server.act({
      intent: read("intent"),
      id: read("id"),
      version: read("version"),
      payload: JSON.parse(read("payload") ?? "null"),
    });
  },
}));

import SplitGroupRoute, { action, loader, shouldRevalidate } from "~/routes/app.split-costs.$group";
import { CONFLICT_MESSAGE } from "~/services/conflict";
import { DINNER, LISBON, LISBON_ACTIVITY, PRIYA, TODAY } from "./splitCosts.fixtures";

/** Each answer is a new object, as it is when it comes over the network. */
const saved = () => ({ success: true });
const LATER = "2026-12-20T12:00:00.000Z";
const refused = (status: number, error: string, conflict?: boolean) =>
  data({ success: false, error, conflict, keyUsed: status === 409 }, { status });
const DOWN = "Flump is not answering.";

let group: SplitGroupResponse;
beforeEach(() => {
  // Which sections are open is remembered.
  localStorage.clear();
  group = LISBON;
  server.act.mockReset();
  server.load.mockReset();
  server.load.mockImplementation(() => ({ group, activity: LISBON_ACTIVITY, today: TODAY }));
});

const ErrorPage = () => <p>The error page</p>;
const Nothing = () => null;

const open = async () => {
  const Stub = createRoutesStub([
    {
      path: "/app/split-costs/:group",
      Component: SplitGroupRoute,
      ErrorBoundary: ErrorPage,
      HydrateFallback: Nothing,
      loader,
      action,
      shouldRevalidate,
    },
  ]);
  render(
    <ToastProvider>
      <Stub initialEntries={[`/app/split-costs/${LISBON.id}`]} />
    </ToastProvider>,
  );
  await screen.findByRole("heading", { level: 1, name: "Lisbon" });
  return userEvent.setup();
};
const press = (name: string) => screen.getByRole("button", { name });
const field = (name: string) => screen.getByRole("textbox", { name });
const costForm = () => screen.queryByRole("dialog", { name: /cost$/ });
const typeCost = async (user: ReturnType<typeof userEvent.setup>, amount: string, what: string) => {
  await user.type(field("Amount"), amount);
  await user.type(field("What was it for?"), what);
};
const sentCosts = () =>
  server.act.mock.calls.map(([sent]) => AddSplitCostRequest.parse(sent.payload));

describe("a save on the group page", () => {
  it("closes its form when it lands, says so, and shows the new figures", async () => {
    const user = await open();
    await user.click(screen.getByTestId("split-add-cost"));
    await typeCost(user, "10", "Taxi");
    server.act.mockImplementation(() => {
      group = { ...LISBON, name: "Porto" };
      return saved();
    });
    await user.click(press("Save"));
    await screen.findByRole("heading", { level: 1, name: "Porto" });
    expect(costForm()).toBeNull();
    expect(screen.getAllByText("Cost added").length).toBeGreaterThan(0);
  });

  it("keeps the form and what was typed when the server is down, and reads nothing again", async () => {
    const user = await open();
    await user.click(screen.getByTestId("split-add-cost"));
    await typeCost(user, "10", "Taxi");
    server.act.mockReturnValue(refused(503, DOWN));
    server.load.mockImplementation(() => {
      throw data(null, { status: 503 });
    });
    await user.click(press("Save"));
    expect(await screen.findByText(DOWN)).toBeDefined();
    expect(field("Amount")).toHaveProperty("value", "10");
    expect(server.load).toHaveBeenCalledTimes(1);
  });

  it("empties the form for the next cost, with a new id, and starts on its amount", async () => {
    const user = await open();
    await user.click(screen.getByTestId("split-add-cost"));
    await typeCost(user, "10", "Taxi");
    server.act.mockImplementation(saved);
    await user.click(press("Save and add another"));
    await waitFor(() => expect(field("Amount")).toHaveProperty("value", ""));
    expect(document.activeElement).toBe(field("Amount"));
    await typeCost(user, "4", "Tea");
    await user.click(press("Save"));
    await waitFor(() => expect(costForm()).toBeNull());
    const sent = sentCosts();
    expect(sent.map((cost) => cost.what)).toEqual(["Taxi", "Tea"]);
    expect(new Set(sent.map((cost) => cost.id)).size).toBe(2);
  });

  it("never leaves the focus on the dialog between one cost and the next", async () => {
    const user = await open();
    await user.click(screen.getByTestId("split-add-cost"));
    await typeCost(user, "10", "Taxi");
    server.act.mockImplementation(saved);
    const focused: Array<string | null> = [];
    const note = (event: FocusEvent) =>
      focused.push(event.target instanceof Element ? event.target.getAttribute("role") : null);
    await user.click(press("Save and add another"));
    document.addEventListener("focusin", note);
    await waitFor(() => expect(field("Amount")).toHaveProperty("value", ""));
    await waitFor(() => expect(document.activeElement).toBe(field("Amount")));
    document.removeEventListener("focusin", note);
    expect(focused).not.toContain("dialog");
  });

  it("gives the focus back to the button that opened the form", async () => {
    const user = await open();
    await user.click(screen.getByTestId("split-add-cost"));
    expect(document.activeElement).toBe(field("Amount"));
    await user.click(press("Cancel"));
    await waitFor(() => expect(costForm()).toBeNull());
    expect(document.activeElement).toBe(screen.getByTestId("split-add-cost"));
  });

  it("closes the next form as usual after Save and add another was refused", async () => {
    const user = await open();
    await user.click(screen.getByTestId("split-add-cost"));
    await typeCost(user, "10", "Taxi");
    server.act.mockReturnValueOnce(refused(503, DOWN)).mockImplementation(saved);
    await user.click(press("Save and add another"));
    await screen.findByText(DOWN);
    await user.click(press("Cancel"));
    // The line went with the form that it was about.
    expect(screen.queryByText(DOWN)).toBeNull();
    await user.click(press("Mark as paid: Tom pays you"));
    await user.click(press("Save"));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("leaves a form alone when a save from somewhere else on the page lands", async () => {
    const user = await open();
    await user.click(press("Activity"));
    const answer = Promise.withResolvers<object>();
    server.act.mockReturnValue(answer.promise);
    await user.click(press("Put it back: Taxi"));
    await user.click(screen.getByTestId("split-add-cost"));
    await user.type(field("Amount"), "10");
    answer.resolve(saved());
    await screen.findAllByText("Cost put back");
    expect(field("Amount")).toHaveProperty("value", "10");
  });

  it("adds a cost typed again after its first was saved, then deleted, with its answer lost", async () => {
    const user = await open();
    const add = async () => {
      await user.click(screen.getByTestId("split-add-cost"));
      await typeCost(user, "10", "Taxi");
      await user.click(press("Save"));
    };
    server.act
      .mockReturnValueOnce(refused(503, DOWN))
      .mockReturnValueOnce(refused(409, SPLIT_REFUSED))
      .mockImplementation(saved);
    await add();
    await screen.findByText(DOWN);
    await user.click(press("Cancel"));
    await add();
    await screen.findByText(SPLIT_REFUSED);
    await user.click(press("Save"));
    await waitFor(() => expect(costForm()).toBeNull());
    const [first, second, third] = sentCosts().map((cost) => cost.id);
    expect(second).toBe(first);
    expect(third).not.toBe(first);
  });

  it("says on the page that a cost was not saved when its form was closed before the answer", async () => {
    const user = await open();
    await user.click(screen.getByTestId("split-add-cost"));
    await typeCost(user, "10", "Taxi");
    const answer = Promise.withResolvers<object>();
    server.act.mockReturnValue(answer.promise);
    await user.click(press("Save"));
    await user.click(press("Cancel"));
    answer.resolve(refused(503, DOWN));
    expect(await screen.findByText(DOWN)).toBeDefined();
    expect(costForm()).toBeNull();
  });

  it("changes the saved cost when an add whose answer was lost is sent again corrected", async () => {
    const user = await open();
    await user.click(screen.getByTestId("split-add-cost"));
    await typeCost(user, "10", "Taxi");
    server.act.mockReturnValueOnce(refused(503, DOWN));
    await user.click(press("Save"));
    await screen.findByText(DOWN);
    await user.clear(field("Amount"));
    await user.type(field("Amount"), "12");
    const [first] = sentCosts();
    const [dinner] = LISBON.costs;
    if (!first || !dinner) {
      throw new Error("no cost was sent");
    }
    server.act.mockImplementationOnce(() => {
      group = {
        ...LISBON,
        costs: [{ ...dinner, id: first.id, createdAt: LATER, updatedAt: LATER }],
      };
      return refused(409, SPLIT_REFUSED);
    });
    await user.click(press("Save"));
    await screen.findByText(SPLIT_REFUSED);
    server.act.mockImplementation(saved);
    await user.click(press("Save"));
    await waitFor(() => expect(costForm()).toBeNull());
    expect(server.act).toHaveBeenLastCalledWith(
      expect.objectContaining({
        intent: "update-cost",
        id: first.id,
        version: LATER,
        payload: expect.objectContaining({ amount: 12 }),
      }),
    );
  });

  it("renames the saved person when an add whose answer was lost is sent again corrected", async () => {
    const user = await open();
    await user.click(press("Add a person"));
    await user.type(field("Name"), "Pria");
    server.act.mockImplementationOnce(() => refused(503, DOWN));
    await user.click(press("Save"));
    await screen.findByText(DOWN);
    const { id } = SplitPersonRequest.parse(server.act.mock.lastCall?.[0].payload);
    await user.clear(field("Name"));
    await user.type(field("Name"), "Pria J");
    server.act.mockImplementationOnce(() => {
      const [first] = LISBON.people;
      const added = first ? [{ ...first, id, name: "Pria", hasFlump: false }] : [];
      group = { ...LISBON, people: [...LISBON.people, ...added] };
      return refused(409, SPLIT_REFUSED);
    });
    await user.click(press("Save"));
    await screen.findByText(SPLIT_REFUSED);
    server.act.mockImplementation(saved);
    await user.click(press("Save"));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(server.act.mock.lastCall?.[0]).toMatchObject({
      intent: "update-person",
      id,
      payload: { name: "Pria J" },
    });
  });

  it("goes back to the page when a payment sent again was already recorded", async () => {
    const user = await open();
    await user.click(press("Mark as paid: Tom pays you"));
    server.act.mockImplementation(({ payload }) => {
      const payment = AddSplitPaymentRequest.parse(payload);
      group = { ...LISBON, payments: [{ ...payment, amount: 10, createdAt: LATER }] };
      return refused(409, "This payment may already be recorded.");
    });
    await user.click(press("Save"));
    expect(await screen.findByText("This payment may already be recorded.")).toBeDefined();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("sends one save at a time", async () => {
    const user = await open();
    await user.click(press("Activity"));
    const answer = Promise.withResolvers<object>();
    server.act.mockReturnValue(answer.promise);
    await user.click(press("Put it back: Taxi"));
    await user.click(screen.getByRole("button", { name: /^Put it back/ }));
    answer.resolve(saved());
    await screen.findAllByText("Cost put back");
    expect(server.act).toHaveBeenCalledTimes(1);
  });

  it("goes on with an edit from the latest when somebody else changed the cost, keeping what was typed", async () => {
    const user = await open();
    await user.click(press("Dinner"));
    await user.type(field("What was it for?"), " out");
    server.act.mockImplementationOnce(() => {
      const costs = LISBON.costs.map((c) =>
        c.id === DINNER ? { ...c, date: "2026-12-19", updatedAt: LATER } : c,
      );
      group = { ...LISBON, costs };
      return refused(412, CONFLICT_MESSAGE, true);
    });
    await user.click(press("Save"));
    await screen.findByText(COST_CHANGED_MEANWHILE);
    expect(server.act.mock.lastCall?.[0].version).toBe(LISBON.costs[0]?.updatedAt);
    expect(field("What was it for?")).toHaveProperty("value", "Dinner out");
    server.act.mockImplementation(saved);
    await user.click(press("Save"));
    await waitFor(() => expect(costForm()).toBeNull());
    expect(server.act.mock.lastCall?.[0]).toMatchObject({
      version: LATER,
      payload: { what: "Dinner out", date: "2026-12-19" },
    });
  });

  it("says on the page that a save was refused when the cost has gone", async () => {
    const user = await open();
    await user.click(press("Dinner"));
    server.act.mockImplementation(() => {
      group = { ...LISBON, costs: LISBON.costs.filter((c) => c.id !== DINNER) };
      return refused(404, SPLIT_REFUSED);
    });
    await user.click(press("Save"));
    expect(await screen.findByText(SPLIT_REFUSED)).toBeDefined();
    expect(costForm()).toBeNull();
  });

  it("shares a cost with somebody who joined while the form was open", async () => {
    group = { ...LISBON, people: LISBON.people.filter((p) => p.id !== PRIYA), costs: [] };
    const user = await open();
    await user.click(screen.getByTestId("split-add-cost"));
    await typeCost(user, "10", "Taxi");
    server.act.mockImplementationOnce(() => {
      group = { ...LISBON, costs: [] };
      return refused(409, SPLIT_REFUSED);
    });
    await user.click(press("Save"));
    await screen.findByText(SPLIT_REFUSED);
    const people = within(screen.getByRole("group", { name: "Split between" }));
    expect(people.getByRole("checkbox", { name: "Priya" })).toHaveProperty("checked", true);
    server.act.mockImplementation(saved);
    await user.click(press("Save"));
    await waitFor(() => expect(costForm()).toBeNull());
    expect(
      sentCosts()
        .at(-1)
        ?.people.map((p) => p.personId),
    ).toContain(PRIYA);
  });
});

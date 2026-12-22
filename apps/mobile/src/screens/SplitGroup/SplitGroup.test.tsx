import { AddSplitCostRequest, AddSplitPaymentRequest } from "@flump/api-contract";
import type { SplitGroupResponse } from "@flump/api-contract";
import { CONFLICT_MESSAGE } from "@flump/copy/conflict";
import { act, render, screen, userEvent, waitFor, within } from "@testing-library/react-native";
import { Alert } from "react-native";
import { ApiProvider } from "../../data/ApiProvider";
import { fail, fakeApi, testQueryClient, withApi } from "../../data/fakeApi";
import {
  DINNER,
  FLAT,
  GROUP,
  LISBON,
  LISBON_ACTIVITY,
  LISBON_COSTS,
  PRIYA,
  SAM,
  TAXI,
  TODAY,
  TOM,
  VERSION,
} from "../../data/splitCostsTestData";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { SplitGroup } from "./SplitGroup";

const LATER = "2026-12-21T09:00:00.000Z";
const PATH = `/split-groups/${GROUP}`;
const now = () => new Date(`${TODAY}T10:00:00.000Z`);

/** The group on the server: a route changes `group` and `activity`, and the next read has them. */
function server(
  start: Partial<SplitGroupResponse> = {},
  activity: Array<unknown> = LISBON_ACTIVITY,
) {
  return { group: { ...LISBON, ...start }, activity };
}

async function show(
  routes: Parameters<typeof fakeApi>[0] = {},
  { state = server(), offline = false } = {},
) {
  const api = fakeApi({
    [`GET ${PATH}`]: () => state.group,
    [`GET ${PATH}/activity`]: () => ({ activity: state.activity }),
    ...routes,
  });
  const props = { offline, onRetry: jest.fn(), onSignOut: jest.fn(), onOpenList: jest.fn() };
  const { ui, queryClient } = withApi(<SplitGroup id={GROUP} now={now} {...props} />, api.client);
  await render(ui);
  if (!offline) {
    await waitFor(() => expect(api.calls.length).toBeGreaterThan(1));
  }
  return { api, props, state, queryClient, user: userEvent.setup() };
}

const writes = (api: ReturnType<typeof fakeApi>) => api.calls.filter((c) => c.method !== "GET");
const reads = (api: ReturnType<typeof fakeApi>) =>
  api.calls.filter((c) => c.method === "GET" && c.path === PATH).length;

const field = (name: string) => screen.getByTestId(`split-cost-form-${name}`);

/** Presses a button of the last system question asked. */
async function answer(button: string) {
  const [title, , buttons] = jest.mocked(Alert.alert).mock.calls.at(-1) ?? [];
  await act(async () => {
    buttons?.find((b) => b.text === button)?.onPress?.();
  });
  return title;
}

const noop = () => undefined;

describe("SplitGroup", () => {
  beforeEach(() => {
    jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
  });
  afterEach(() => jest.restoreAllMocks());

  it("shows where the reader stands, how to settle, the costs and the people", async () => {
    await show();
    // Worked by hand beside the fixture: Sam is owed 35.00, Priya owes 5.00 and Tom 30.00.
    expect(await screen.findByLabelText("You are owed, £35.00, Your cost is £55.00.")).toBeTruthy();
    expect(screen.getByLabelText("Tom pays you, £30.00")).toBeOnTheScreen();
    expect(screen.getByLabelText("Priya pays you, £5.00")).toBeOnTheScreen();
    expect(screen.getByText("£140.00 in all")).toBeOnTheScreen();
    expect(
      screen.getByRole("button", {
        name: "Dinner, 19 Dec 2026, paid by Priya, paid as €58.00, £50.00, Your part £25.00",
      }),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText("You, Are owed £35.00")).toBeOnTheScreen();
    expect(screen.getByLabelText("Tom, Owes £30.00")).toBeOnTheScreen();
  });

  it("adds a cost, says so, and shows the new figures once the sheet closes", async () => {
    const state = server();
    const { api, user } = await show(
      {
        [`POST ${PATH}/costs`]: (body) => {
          const { id, what, amount } = AddSplitCostRequest.parse(body);
          const parts = [SAM, PRIYA, TOM].map((personId) => ({
            personId,
            amount: 10,
            shares: null,
          }));
          const cost = { ...LISBON_COSTS[1], id, what, amount, parts, paidBy: SAM };
          state.group = { ...state.group, costs: [cost, ...state.group.costs] };
          return { cost };
        },
      },
      { state },
    );
    await user.press(await screen.findByTestId("split-add-cost"));
    await user.type(field("amount"), "30");
    await user.type(field("what"), "Museum");
    await user.press(field("submit"));
    expect(await screen.findByText("Cost added")).toBeOnTheScreen();
    expect(screen.queryByTestId("split-sheet")).toBeNull();
    // Sam paid 30.00 more and his part is 10.00: 35.00 + 20.00.
    expect(screen.getByLabelText("You are owed, £55.00, Your cost is £65.00.")).toBeTruthy();
    expect(writes(api)).toHaveLength(1);
  });

  it("Save and add another starts an empty form with an id of its own", async () => {
    const { api, user } = await show({ [`POST ${PATH}/costs`]: () => ({ cost: LISBON_COSTS[0] }) });
    await user.press(await screen.findByTestId("split-add-cost"));
    await user.type(field("amount"), "30");
    await user.type(field("what"), "Museum");
    await user.press(field("another"));
    expect(await screen.findByText("Cost added")).toBeOnTheScreen();
    expect(field("what").props.value).toBe("");
    await user.type(field("amount"), "8");
    await user.type(field("what"), "Ice cream");
    await user.press(field("submit"));
    await waitFor(() => expect(screen.queryByTestId("split-sheet")).toBeNull());
    const ids = writes(api).map((c) => AddSplitCostRequest.parse(c.body).id);
    expect(new Set(ids).size).toBe(2);
  });

  it("an edit sends the version the form was opened with", async () => {
    const { api, user } = await show({
      [`PATCH ${PATH}/costs/${FLAT}`]: () => ({ cost: LISBON_COSTS[1] }),
    });
    await user.press(await screen.findByTestId(`split-cost-${FLAT}`));
    await user.clear(field("what"));
    await user.type(field("what"), "Apartment");
    await user.press(field("submit"));
    expect(await screen.findByText("Cost saved")).toBeOnTheScreen();
    expect(writes(api)[0]).toMatchObject({
      method: "PATCH",
      path: `${PATH}/costs/${FLAT}`,
      ifMatch: `"${VERSION}"`,
      body: { what: "Apartment", amount: 90 },
    });
    expect(writes(api)[0]?.body).not.toHaveProperty("id");
  });

  it("starts the form again from the latest when somebody else changed the cost first", async () => {
    const state = server();
    let theirs = true;
    const { api, user } = await show(
      {
        [`PATCH ${PATH}/costs/${FLAT}`]: () => {
          if (!theirs) {
            return { cost: LISBON_COSTS[1] };
          }
          theirs = false;
          const changed = { ...LISBON_COSTS[1], what: "Flat with a balcony", updatedAt: LATER };
          state.group = { ...state.group, costs: [LISBON_COSTS[0], changed] };
          return fail("client", 412);
        },
      },
      { state },
    );
    await user.press(await screen.findByTestId(`split-cost-${FLAT}`));
    await user.type(field("what"), " by the sea");
    await user.press(field("submit"));
    expect(await screen.findByText(CONFLICT_MESSAGE)).toBeOnTheScreen();
    await waitFor(() => expect(field("what").props.value).toBe("Flat with a balcony"));
    await user.press(field("submit"));
    expect(await screen.findByText("Cost saved")).toBeOnTheScreen();
    // Never the new version with the old details.
    expect(writes(api)[1]).toMatchObject({
      ifMatch: `"${LATER}"`,
      body: { what: "Flat with a balcony" },
    });
  });

  it("an add whose answer was lost is sent as an edit once it is seen to be saved", async () => {
    const state = server();
    let savedId = "";
    const { api, user } = await show(
      {
        [`POST ${PATH}/costs`]: (body) => {
          savedId = AddSplitCostRequest.parse(body).id;
          const cost = { ...LISBON_COSTS[1], id: savedId, what: "Musuem", updatedAt: LATER };
          state.group = { ...state.group, costs: [cost, ...state.group.costs] };
          return fail("unavailable", 503);
        },
      },
      { state },
    );
    await user.press(await screen.findByTestId("split-add-cost"));
    await user.type(field("amount"), "30");
    await user.type(field("what"), "Musuem");
    await user.press(field("submit"));
    expect(
      await screen.findByText("We could not save that. Check your connection and try again."),
    ).toBeOnTheScreen();
    // The page has read it by now, behind the form, which keeps what was typed.
    await waitFor(() => expect(reads(api)).toBe(2));
    expect(field("what").props.value).toBe("Musuem");
    await user.clear(field("what"));
    await user.type(field("what"), "Museum");
    await user.press(field("submit"));
    await waitFor(() => expect(writes(api)).toHaveLength(2));
    expect(writes(api)[1]).toMatchObject({
      method: "PATCH",
      path: `${PATH}/costs/${savedId}`,
      ifMatch: `"${LATER}"`,
      body: { what: "Museum" },
    });
  });

  it("deletes a cost after asking, and puts it back from the activity", async () => {
    const { api, user } = await show({
      [`DELETE ${PATH}/costs/${DINNER}`]: () => ({ id: DINNER }),
      [`POST ${PATH}/costs/${TAXI}/restore`]: () => ({ cost: LISBON_COSTS[0] }),
    });
    await user.press(await screen.findByTestId(`split-cost-${DINNER}`));
    await user.press(field("delete"));
    expect(writes(api)).toHaveLength(0);
    expect(await answer("Cancel")).toBe("Delete Dinner?");
    expect(writes(api)).toHaveLength(0);
    await user.press(field("delete"));
    await answer("Delete cost");
    expect(await screen.findByText("Cost deleted")).toBeOnTheScreen();
    expect(screen.queryByTestId("split-sheet")).toBeNull();
    await user.press(screen.getByText("Activity"));
    expect(screen.getByLabelText("You added Flat, £90.00, 20 Dec 2026")).toBeOnTheScreen();
    await user.press(screen.getByRole("button", { name: "Put it back: Taxi" }));
    expect(await screen.findByText("Cost put back")).toBeOnTheScreen();
    expect(writes(api).map((c) => c.path)).toEqual([
      `${PATH}/costs/${DINNER}`,
      `${PATH}/costs/${TAXI}/restore`,
    ]);
  });

  it("closes a form when somebody else deleted its cost, and says so on the page", async () => {
    const state = server();
    const { user } = await show(
      {
        [`PATCH ${PATH}/costs/${DINNER}`]: () => {
          state.group = { ...state.group, costs: [LISBON_COSTS[1]] };
          return fail("not-found", 404);
        },
      },
      { state },
    );
    await user.press(await screen.findByTestId(`split-cost-${DINNER}`));
    await user.press(field("submit"));
    expect(await screen.findByTestId("split-group-alert")).toHaveTextContent(
      /^That change could not be saved\./,
    );
    expect(screen.queryByTestId("split-sheet")).toBeNull();
    await user.press(screen.getByTestId("split-add-cost"));
    expect(screen.queryByText(/^That change could not be saved\./)).toBeNull();
  });

  it("marks a line as paid, changing the amount if only part was", async () => {
    const { api, user } = await show({ [`POST ${PATH}/payments`]: () => ({}) });
    await user.press(await screen.findByRole("button", { name: "Mark as paid: Priya pays you" }));
    expect(screen.getByTestId("split-payment-form-amount").props.value).toBe("5");
    await user.press(screen.getByTestId("split-payment-form-submit"));
    expect(await screen.findByText("Payment recorded")).toBeOnTheScreen();
    expect(writes(api)[0]?.body).toMatchObject({ from: PRIYA, to: SAM, amount: 5, date: TODAY });
  });

  it("a payment already recorded by a lost try closes its form and is put right from the page", async () => {
    const state = server();
    let posts = 0;
    const { user } = await show(
      {
        [`POST ${PATH}/payments`]: (body) => {
          posts += 1;
          if (posts === 1) {
            return fail("unavailable", 503);
          }
          const { id, from, to, date } = AddSplitPaymentRequest.parse(body);
          const payment = { id, from, to, date, amount: 4, createdAt: LATER };
          state.group = { ...state.group, payments: [payment] };
          return fail("client", 409);
        },
      },
      { state },
    );
    await user.press(await screen.findByRole("button", { name: "Mark as paid: Priya pays you" }));
    await user.press(screen.getByTestId("split-payment-form-submit"));
    await screen.findByTestId("split-payment-form-error");
    await user.press(screen.getByTestId("split-payment-form-submit"));
    expect(await screen.findByTestId("split-group-alert")).toHaveTextContent(
      /^This payment may already be recorded/,
    );
    expect(screen.queryByTestId("split-sheet")).toBeNull();
  });

  it("deletes a payment after asking", async () => {
    const payment = { id: TAXI, from: PRIYA, to: SAM, amount: 5, date: TODAY, createdAt: LATER };
    const { api, user } = await show(
      { [`DELETE ${PATH}/payments/${TAXI}`]: () => ({ id: TAXI }) },
      { state: server({ payments: [payment] }) },
    );
    await user.press(await screen.findByText("Payments"));
    await user.press(screen.getByRole("button", { name: "Delete payment: Priya paid you" }));
    expect(await answer("Delete payment")).toBe("Delete this payment of £5.00?");
    expect(await screen.findByText("Payment deleted")).toBeOnTheScreen();
    expect(writes(api)).toHaveLength(1);
  });

  it("adds, changes and removes a person", async () => {
    const ana = { id: TAXI, name: "Ana", hasFlump: false, hasLeft: false, updatedAt: VERSION };
    const { api, user } = await show(
      {
        [`POST ${PATH}/people`]: () => ({ person: ana }),
        [`PATCH ${PATH}/people/${TOM}`]: () => ({ person: ana }),
        [`DELETE ${PATH}/people/${TAXI}`]: () => fail("client", 409),
      },
      { state: server({ people: [...LISBON.people, ana] }) },
    );
    await user.press(await screen.findByTestId("split-add-person"));
    await user.type(screen.getByTestId("split-person-form-name"), "Jo");
    await user.press(screen.getByTestId("split-person-form-submit"));
    expect(await screen.findByText("Person added")).toBeOnTheScreen();

    // Tom is in the flat, so he can be marked as left and not removed.
    await user.press(screen.getByTestId(`split-person-${TOM}`));
    expect(screen.queryByTestId("split-person-form-remove")).toBeNull();
    await user.press(screen.getByTestId("split-person-form-left"));
    await user.press(screen.getByTestId("split-person-form-submit"));
    expect(await screen.findByText("Person saved")).toBeOnTheScreen();

    await user.press(screen.getByTestId(`split-person-${TAXI}`));
    await user.press(screen.getByTestId("split-person-form-remove"));
    expect(await answer("Remove person")).toBe("Remove Ana?");
    expect(await screen.findByTestId("split-person-form-error")).toHaveTextContent(
      /^They are in a cost or a payment/,
    );
    expect(writes(api).map(({ method, body, ifMatch }) => [method, body, ifMatch])).toEqual([
      ["POST", { id: expect.any(String), name: "Jo" }, undefined],
      ["PATCH", { name: "Tom", hasLeft: true }, `"${VERSION}"`],
      ["DELETE", undefined, undefined],
    ]);
  });

  it("does not offer to change somebody who has their own Flump account", async () => {
    const people = LISBON.people.map((p) => (p.id === PRIYA ? { ...p, hasFlump: true } : p));
    await show({}, { state: server({ people }) });
    expect((await screen.findByTestId(`split-person-${PRIYA}`)).props.accessibilityRole).toBe(
      undefined,
    );
    expect(screen.getByTestId(`split-person-${SAM}`).props.accessibilityRole).toBe("button");
  });

  it("changes the group's name, and never its currency once there are costs", async () => {
    const { api, user } = await show({ [`PATCH ${PATH}`]: () => LISBON });
    await user.press(await screen.findByTestId("split-edit-group"));
    expect(screen.queryByTestId("split-edit-group-form-currency")).toBeNull();
    await user.type(screen.getByTestId("split-edit-group-form-name"), " 2026");
    await user.press(screen.getByTestId("split-edit-group-form-submit"));
    expect(await screen.findByText("Group saved")).toBeOnTheScreen();
    expect(writes(api)[0]).toMatchObject({
      body: { name: "Lisbon 2026" },
      ifMatch: `"${VERSION}"`,
    });
  });

  it("warns that the last person with an account deletes the group, then goes to the list", async () => {
    const { api, props, user } = await show({
      [`POST ${PATH}/leave`]: () => ({ groupDeleted: true }),
    });
    await user.press(await screen.findByTestId("split-leave-group"));
    expect(await answer("Delete group")).toBe("Delete Lisbon?");
    await waitFor(() => expect(props.onOpenList).toHaveBeenCalledTimes(1));
    expect(writes(api)[0]?.body).toEqual({ deletesGroup: true });
    // The group is not read again: it is not there any more.
    expect(reads(api)).toBe(1);
  });

  it("leaves a group others can still open, and stays put when that is refused", async () => {
    const people = LISBON.people.map((p) => (p.id === PRIYA ? { ...p, hasFlump: true } : p));
    const { api, props, user } = await show(
      { [`POST ${PATH}/leave`]: () => fail("client", 409) },
      { state: server({ people }) },
    );
    await user.press(await screen.findByTestId("split-leave-group"));
    expect(await answer("Leave group")).toBe("Leave Lisbon?");
    expect(await screen.findByTestId("split-group-alert")).toBeOnTheScreen();
    expect(writes(api)[0]?.body).toEqual({ deletesGroup: false });
    expect(props.onOpenList).not.toHaveBeenCalled();
  });

  it("an empty group asks for its first cost and has nothing to settle", async () => {
    await show({}, { state: server({ costs: [] }, []) });
    expect(await screen.findByText("No costs yet")).toBeOnTheScreen();
    expect(screen.queryByTestId("split-settle")).toBeNull();
    expect(screen.queryByText("Activity")).toBeNull();
    expect(screen.getByLabelText("Your balance, £0.00, Your cost is £0.00.")).toBeTruthy();
  });

  it("shows the newest twenty costs, then the older ones", async () => {
    const costs = Array.from({ length: 21 }, (_, i) => ({
      ...LISBON_COSTS[1],
      id: `00000000-0000-4000-8000-0000000003${String(i).padStart(2, "0")}`,
      what: `Cost ${i + 1}`,
    }));
    const { user } = await show({}, { state: server({ costs }) });
    expect(await screen.findByText("Cost 20")).toBeOnTheScreen();
    expect(screen.queryByText("Cost 21")).toBeNull();
    await user.press(screen.getByText("Show older costs"));
    expect(screen.getByText("Cost 21")).toBeOnTheScreen();
  });

  it("leaves out a kind of change this version has no words for, and keeps the rest", async () => {
    const newer = { ...LISBON_ACTIVITY[1], id: TOM, kind: "costPinned" };
    const state = server({}, [newer, ...LISBON_ACTIVITY]);
    const { user } = await show({}, { state });
    await user.press(await screen.findByText("Activity"));
    const list = within(screen.getByTestId("split-activity"));
    expect(list.getByText("You deleted Taxi, £12.50")).toBeOnTheScreen();
    expect(list.queryByTestId(`split-activity-${TOM}`)).toBeNull();
  });

  it("says the group is not here when it is gone, even with its figures still held", async () => {
    let gone = false;
    const { props, queryClient, user } = await show({
      [`GET ${PATH}`]: () => (gone ? fail("not-found", 404) : LISBON),
    });
    await screen.findByText("Dinner");
    gone = true;
    await act(() => queryClient.invalidateQueries());
    expect(await screen.findByText("This group is not here")).toBeOnTheScreen();
    expect(screen.queryByText("Dinner")).toBeNull();
    await user.press(screen.getByTestId("split-group-gone-back"));
    expect(props.onOpenList).toHaveBeenCalledTimes(1);
  });

  it("a failed read is a failure with Try again", async () => {
    let fails = true;
    const { user } = await show({ [`GET ${PATH}`]: () => (fails ? fail("client", 400) : LISBON) });
    expect(await screen.findByText("We could not load this group")).toBeOnTheScreen();
    fails = false;
    await user.press(screen.getByTestId("split-group-retry"));
    expect(await screen.findByText("Dinner")).toBeOnTheScreen();
  });

  it("offline it shows the Offline state and sends nothing", async () => {
    const { api } = await show({}, { offline: true });
    expect(screen.getByText("We could not reach Flump")).toBeOnTheScreen();
    expect(api.calls.filter((c) => c.path.startsWith("/split-groups"))).toEqual([]);
  });

  it("holds at 200% text", async () => {
    const api = fakeApi({
      [`GET ${PATH}`]: () => LISBON,
      [`GET ${PATH}/activity`]: () => ({ activity: LISBON_ACTIVITY }),
    });

    await expectHoldsAtDoubleText(
      <ApiProvider client={api.client} queryClient={testQueryClient()}>
        <SplitGroup
          id={GROUP}
          offline={false}
          now={now}
          onRetry={noop}
          onSignOut={noop}
          onOpenList={noop}
        />
      </ApiProvider>,
      { ready: async () => void (await screen.findByText("Dinner")) },
    );
  });
});

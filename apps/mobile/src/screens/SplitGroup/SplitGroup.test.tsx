import {
  AddSplitCostRequest,
  AddSplitPaymentRequest,
  SplitPersonRequest,
} from "@flump/api-contract";
import type { SplitGroupResponse } from "@flump/api-contract";
import { CONFLICT_MESSAGE } from "@flump/copy/conflict";
import { COST_CHANGED_MEANWHILE, SPLIT_GONE as GONE, SPLIT_PHONE } from "@flump/copy/splitCosts";
import {
  act,
  fireEvent,
  render,
  screen,
  userEvent,
  waitFor,
  within,
} from "@testing-library/react-native";
import { Alert } from "react-native";
import { OFFLINE_EDITS, SAVE_NEEDS_CONNECTION } from "../../copy/offline";
import { ApiProvider } from "../../data/ApiProvider";
import { fail, fakeApi, testQueryClient, withApi } from "../../data/fakeApi";
import type { QueuedEdit } from "../../data/outbox";
import { OutboxProvider } from "../../data/OutboxProvider";
import { queryKeys } from "../../data/queryKeys";
import {
  DINNER,
  FLAT,
  GROUP,
  keptCostEdit,
  LISBON,
  LISBON_ACTIVITY,
  LISBON_COSTS,
  PRIYA,
  SAM,
  TAXI,
  TODAY,
  TOM,
  TRAM,
  VERSION,
} from "../../data/splitCostsTestData";
import { memoryOutboxDevice } from "../../testing/outboxDevice";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { SplitGroup } from "./SplitGroup";

const SAVE_FAILED = SPLIT_PHONE.saveFailed;
const LATER = "2026-12-21T09:00:00.000Z";
const PATH = `/split-groups/${GROUP}`;
const WEB = "https://app.flump.test";
const TOKEN = "a1B2c3D4e5".repeat(4) + "xyz";
const LINK = `${WEB}/split/${TOKEN}`;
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
  const props = {
    offline,
    onRetry: jest.fn(),
    onSignOut: jest.fn(),
    onOpenList: jest.fn(),
    webAppOrigin: WEB,
    share: jest.fn().mockResolvedValue(undefined),
    clipboard: { copy: jest.fn().mockResolvedValue(true) },
  };
  const page = (over: { offline?: boolean; webAppOrigin?: string | null } = {}) => (
    <SplitGroup id={GROUP} now={now} {...props} {...over} />
  );
  const { ui, queryClient } = withApi(page(), api.client);
  const view = await render(ui);
  if (!offline) {
    await waitFor(() => expect(api.calls.length).toBeGreaterThan(1));
  }
  return {
    api,
    props,
    state,
    queryClient,
    user: userEvent.setup(),
    unmount: view.unmount,
    rerender: (over: { offline?: boolean; webAppOrigin?: string | null }) =>
      view.rerender(withApi(page(over), api.client, queryClient).ui),
  };
}

const writes = (api: ReturnType<typeof fakeApi>) => api.calls.filter((c) => c.method !== "GET");
const reads = (api: ReturnType<typeof fakeApi>) =>
  api.calls.filter((c) => c.method === "GET" && c.path === PATH).length;

const field = (name: string) => screen.getByTestId(`split-cost-form-${name}`);
const canPullDown = () =>
  screen.getByTestId("split-sheet-window").props.allowSwipeDismissal === true;

const shareButton = (name: string) => screen.getByTestId(`split-share-form-${name}`);

const personName = () => screen.getByTestId("split-person-form-name");

/** Presses a button of the last system question asked. */
async function answer(button: string) {
  const [title, , buttons] = jest.mocked(Alert.alert).mock.calls.at(-1) ?? [];
  await act(async () => {
    buttons?.find((b) => b.text === button)?.onPress?.();
  });
  return title;
}

/** The group's link on the server, as `state.token`. */
const linkRoutes = (state: { token: string | null }) => {
  const answer = () => ({ link: state.token === null ? null : { token: state.token } });
  return {
    [`GET ${PATH}/link`]: answer,
    [`POST ${PATH}/link`]: () => {
      state.token = TOKEN;
      return answer();
    },
    [`DELETE ${PATH}/link`]: () => {
      state.token = null;
      return answer();
    },
  };
};

const noop = () => undefined;
const lostAnswer = () => fail("unavailable", 503);
const sheetClosed = () => waitFor(() => expect(screen.queryByTestId("split-sheet")).toBeNull());

/** Adds £30 costs one after the other, each from a new form, with these answers. */
const addsFromNewForms = async (answers: Array<typeof lostAnswer | (() => object)>) => {
  const { api, user } = await show({ [`POST ${PATH}/costs`]: () => answers.shift()?.() });
  const add = async (what: string) => {
    const before = writes(api).length;
    await user.press(await screen.findByTestId("split-add-cost"));
    await user.type(field("amount"), "30");
    await user.type(field("what"), what);
    await user.press(field("submit"));
    await waitFor(() => expect(writes(api)).toHaveLength(before + 1));
    return AddSplitCostRequest.parse(writes(api)[before]?.body).id;
  };
  const cancel = async () => {
    await screen.findByTestId("split-cost-form-error");
    await user.press(field("cancel"));
    await sheetClosed();
  };
  return { add, cancel };
};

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

  it("asks once for a day's exchange rate, and keeps it when the signal goes", async () => {
    const { api, user, rerender } = await show({
      [`GET /exchange-rates/${TODAY}`]: () => ({
        day: TODAY,
        rates: { EUR: 1, GBP: 0.8 },
        source: "new to this version",
      }),
    });
    const inEuros = async () => {
      await user.press(await screen.findByTestId("split-add-cost"));
      await user.press(field("currency"));
      await user.press(field("currency-option-EUR"));
    };
    await inEuros();
    // One pound buys 1 / 0.8 euros.
    await waitFor(() => expect(field("rate").props.value).toBe("1.25"));
    await user.press(field("cancel"));
    await inEuros();
    await waitFor(() => expect(field("rate").props.value).toBe("1.25"));
    expect(api.calls.filter((c) => c.path.startsWith("/exchange-rates/"))).toHaveLength(1);
    // Losing the signal never changes the rate in an open form.
    await rerender({ offline: true });
    expect(field("rate").props.value).toBe("1.25");
  });

  it("stops waiting for a rate after six seconds on a weak signal", async () => {
    let answer: (body: unknown) => void = noop;
    const { user } = await show({
      [`GET /exchange-rates/${TODAY}`]: () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
    });
    await user.press(await screen.findByTestId("split-add-cost"));
    await user.press(field("currency"));
    jest.useFakeTimers();
    try {
      await act(async () => {
        void fireEvent.press(field("currency-option-EUR"));
        await Promise.resolve();
      });
      expect(field("rate").props.value).toBe("");
      await act(async () => jest.advanceTimersByTimeAsync(6000));
      expect(field("rate").props.value).toBe("1.16");
      // Too late to change what the form shows.
      await act(async () => answer({ day: TODAY, rates: { EUR: 1, GBP: 0.8 } }));
      expect(field("rate").props.value).toBe("1.16");
    } finally {
      jest.useRealTimers();
    }
  });

  it("an exchange rate that cannot be had leaves the last one used in the group", async () => {
    const { user } = await show({
      [`GET /exchange-rates/${TODAY}`]: () => fail("unavailable", 503),
    });
    await user.press(await screen.findByTestId("split-add-cost"));
    await user.press(field("currency"));
    await user.press(field("currency-option-EUR"));
    await waitFor(() => expect(field("rate").props.value).toBe("1.16"));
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

  it("keeps what was typed in a cost somebody else changed first, and the rest as they left it", async () => {
    const state = server();
    let theirs = true;
    const { api, user } = await show(
      {
        [`PATCH ${PATH}/costs/${FLAT}`]: () => {
          if (!theirs) {
            return { cost: LISBON_COSTS[1] };
          }
          theirs = false;
          const changed = { ...LISBON_COSTS[1], date: "2026-12-19", updatedAt: LATER };
          state.group = { ...state.group, costs: [LISBON_COSTS[0], changed] };
          return fail("client", 412);
        },
      },
      { state },
    );
    await user.press(await screen.findByTestId(`split-cost-${FLAT}`));
    await user.type(field("what"), " by the sea");
    await user.press(field("submit"));
    expect(await screen.findByText(COST_CHANGED_MEANWHILE)).toBeOnTheScreen();
    const typed = `${LISBON_COSTS[1].what} by the sea`;
    expect(field("what").props.value).toBe(typed);
    await user.press(field("submit"));
    expect(await screen.findByText("Cost saved")).toBeOnTheScreen();
    // Never the new version with the old details.
    expect(writes(api)[1]).toMatchObject({
      ifMatch: `"${LATER}"`,
      body: { what: typed, date: "2026-12-19" },
    });
  });

  it("holds the sheet around what it kept after somebody else's change", async () => {
    const state = server();
    const { user } = await show(
      {
        [`PATCH ${PATH}/costs/${FLAT}`]: () => {
          const changed = { ...LISBON_COSTS[1], date: "2026-12-19", updatedAt: LATER };
          state.group = { ...state.group, costs: [LISBON_COSTS[0], changed] };
          return fail("client", 412);
        },
      },
      { state },
    );
    await user.press(await screen.findByTestId(`split-cost-${FLAT}`));
    expect(canPullDown()).toBe(true);
    await user.type(field("what"), " by the sea");
    await user.press(field("submit"));
    expect(await screen.findByText(COST_CHANGED_MEANWHILE)).toBeOnTheScreen();
    expect(canPullDown()).toBe(false);
  });

  it("keeps what is typed after a conflict whose latest version could not be read", async () => {
    const state = server();
    const theirs = { ...LISBON_COSTS[1], date: "2026-12-19", updatedAt: LATER };
    let isDown = false;
    const { api, queryClient, user } = await show(
      {
        [`GET ${PATH}`]: () => (isDown ? fail("client", 400) : state.group),
        [`PATCH ${PATH}/costs/${FLAT}`]: () => {
          if (writes(api).at(-1)?.ifMatch === `"${LATER}"`) {
            return { cost: theirs };
          }
          isDown = state.group.costs[1] !== theirs;
          state.group = { ...state.group, costs: [LISBON_COSTS[0], theirs] };
          return fail("client", 412);
        },
      },
      { state },
    );
    await user.press(await screen.findByTestId(`split-cost-${FLAT}`));
    await user.type(field("what"), " one");
    await user.press(field("submit"));
    expect(await screen.findByText(SAVE_FAILED)).toBeOnTheScreen();
    await user.type(field("what"), " two");
    isDown = false;
    await act(() => queryClient.invalidateQueries());
    const typed = `${LISBON_COSTS[1].what} one two`;
    expect(field("what").props.value).toBe(typed);
    await user.press(field("submit"));
    expect(await screen.findByText(COST_CHANGED_MEANWHILE)).toBeOnTheScreen();
    expect(field("what").props.value).toBe(typed);
    await user.press(field("submit"));
    expect(await screen.findByText("Cost saved")).toBeOnTheScreen();
    expect(writes(api).at(-1)).toMatchObject({ body: { what: typed, date: "2026-12-19" } });
  });

  it("never adds a cost again while it cannot tell whether the first is there", async () => {
    let isDown = false;
    const state = server();
    const { api, user } = await show(
      {
        [`GET ${PATH}`]: () => (isDown ? fail("client", 400) : state.group),
        [`POST ${PATH}/costs`]: () => {
          const isFirst = !isDown;
          isDown = true;
          return isFirst ? fail("unavailable", 500) : fail("client", 409);
        },
      },
      { state },
    );
    await user.press(await screen.findByTestId("split-add-cost"));
    await user.type(field("amount"), "30");
    await user.type(field("what"), "Museum");
    for (const tries of [1, 2, 3]) {
      await user.press(field("submit"));
      await waitFor(() => expect(writes(api)).toHaveLength(tries));
      expect(await screen.findByText(SAVE_FAILED)).toBeOnTheScreen();
    }
    const ids = writes(api).map((c) => AddSplitCostRequest.parse(c.body).id);
    expect(new Set(ids).size).toBe(1);
  });

  it("an add whose answer was lost is sent as an edit once it is seen to be saved", async () => {
    const state = server();
    let savedId = "";
    const { api, user } = await show(
      {
        [`POST ${PATH}/costs`]: (body) => {
          savedId = AddSplitCostRequest.parse(body).id;
          const cost = { ...LISBON_COSTS[1], id: savedId, what: "Musuem", createdAt: VERSION };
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
      ifMatch: `"${VERSION}"`,
      body: { what: "Museum" },
    });
  });

  it("an add that was saved never undoes what somebody else has changed since", async () => {
    const state = server();
    let savedId = "";
    const { api, user } = await show(
      {
        [`POST ${PATH}/costs`]: (body) => {
          savedId = AddSplitCostRequest.parse(body).id;
          // Priya has put the amount right by the time the page reads it again.
          const parts = [SAM, PRIYA].map((personId) => ({ personId, amount: 30, shares: null }));
          const saved = { id: savedId, what: "Museum", amount: 60, parts, updatedAt: LATER };
          state.group = {
            ...state.group,
            costs: [{ ...LISBON_COSTS[1], ...saved }, ...state.group.costs],
          };
          return fail("unavailable", 503);
        },
      },
      { state },
    );
    await user.press(await screen.findByTestId("split-add-cost"));
    await user.type(field("amount"), "30");
    await user.type(field("what"), "Museum");
    await user.press(field("submit"));
    await screen.findByText(SAVE_FAILED);
    await waitFor(() => expect(reads(api)).toBe(2));
    await user.press(field("submit"));
    expect(await screen.findByText(CONFLICT_MESSAGE)).toBeOnTheScreen();
    expect(writes(api)).toHaveLength(1);
    expect(field("amount").props.value).toBe("60");
  });

  it("a person whose add was saved can be corrected, unless somebody has renamed them", async () => {
    const state = server();
    let saved = { id: "", name: "", hasFlump: false, hasLeft: false, updatedAt: VERSION };
    const put = (name: string) => {
      saved = { ...saved, name };
      state.group = { ...state.group, people: [...LISBON.people, saved] };
    };
    const { api, queryClient, user } = await show(
      {
        [`POST ${PATH}/people`]: (body) => {
          const { id, name } = SplitPersonRequest.parse(body);
          saved = { ...saved, id };
          put(name);
          return fail("unavailable", 503);
        },
      },
      { state },
    );
    await user.press(await screen.findByTestId("split-add-person"));
    await user.type(personName(), "An");
    await user.press(screen.getByTestId("split-person-form-submit"));
    await screen.findByText(SAVE_FAILED);
    await waitFor(() => expect(reads(api)).toBe(2));
    put("Annabel");
    await act(() => queryClient.invalidateQueries());
    await user.press(screen.getByTestId("split-person-form-submit"));
    expect(await screen.findByText(CONFLICT_MESSAGE)).toBeOnTheScreen();
    expect(writes(api)).toHaveLength(1);
    expect(personName().props.value).toBe("Annabel");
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
    expect(await screen.findByText(GONE)).toBeOnTheScreen();
    expect(screen.queryByTestId("split-sheet")).toBeNull();
    await user.press(screen.getByTestId("split-add-cost"));
    expect(screen.queryByText(GONE)).toBeNull();
  });

  it("says so too when the cost goes while its form is only open", async () => {
    const state = server();
    const { queryClient, user } = await show({}, { state });
    await user.press(await screen.findByTestId(`split-cost-${DINNER}`));
    state.group = { ...state.group, costs: [LISBON_COSTS[1]] };
    await act(() => queryClient.invalidateQueries());
    expect(await screen.findByText(GONE)).toBeOnTheScreen();
    expect(screen.queryByTestId("split-sheet")).toBeNull();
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

  it("a payment that was saved is said to be recorded, though its answer was lost", async () => {
    const state = server();
    const { api, user } = await show(
      {
        [`POST ${PATH}/payments`]: (body) => {
          const payment = { ...AddSplitPaymentRequest.parse(body), createdAt: LATER };
          state.group = { ...state.group, payments: [payment] };
          return fail("unavailable", 503);
        },
      },
      { state },
    );
    await user.press(await screen.findByRole("button", { name: "Mark as paid: Priya pays you" }));
    await user.press(screen.getByTestId("split-payment-form-submit"));
    expect(await screen.findByText("Payment of £5.00 recorded")).toBeOnTheScreen();
    expect(screen.queryByTestId("split-sheet")).toBeNull();
    expect(screen.queryByText(SAVE_FAILED)).toBeNull();
    expect(writes(api)).toHaveLength(1);
  });

  it("a cost typed again in a new form is the same cost while its first answer is lost", async () => {
    const { add, cancel } = await addsFromNewForms([lostAnswer, lostAnswer, () => ({})]);
    const first = await add("Museum");
    await cancel();
    const other = await add("Tapas");
    expect(other).not.toBe(first);
    await cancel();
    expect(await add("Tapas")).toBe(other);
  });

  it("a cost typed again is one of its own after one turned down for good, and after a save", async () => {
    const { add, cancel } = await addsFromNewForms([
      () => fail("client", 409),
      () => ({}),
      () => ({}),
    ]);
    const refused = await add("Tapas");
    await cancel();
    const saved = await add("Tapas");
    expect(saved).not.toBe(refused);
    await sheetClosed();
    expect(await add("Tapas")).not.toBe(saved);
  });

  it("a payment tried again from a new form after a lost answer is the same payment", async () => {
    const { api, user } = await show({
      [`POST ${PATH}/payments`]: () => fail("unavailable", 503),
    });
    await screen.findByText("Dinner");
    for (const tries of [1, 2]) {
      await user.press(screen.getByRole("button", { name: "Mark as paid: Priya pays you" }));
      await user.press(screen.getByTestId("split-payment-form-submit"));
      await screen.findByText(SAVE_FAILED);
      expect(writes(api)).toHaveLength(tries);
      await user.press(screen.getByTestId("split-payment-form-cancel"));
    }
    const ids = writes(api).map((c) => AddSplitPaymentRequest.parse(c.body).id);
    expect(ids[1]).toBe(ids[0]);
  });

  it("the payment after one that was recorded has an id of its own", async () => {
    const { api, user } = await show({ [`POST ${PATH}/payments`]: () => ({}) });
    await screen.findByText("Dinner");
    for (const count of [1, 2]) {
      await user.press(screen.getByRole("button", { name: "Mark as paid: Priya pays you" }));
      await user.press(screen.getByTestId("split-payment-form-submit"));
      await waitFor(() => expect(writes(api)).toHaveLength(count));
      await waitFor(() => expect(screen.queryByTestId("split-sheet")).toBeNull());
    }
    const ids = writes(api).map((c) => AddSplitPaymentRequest.parse(c.body).id);
    expect(ids[1]).not.toBe(ids[0]);
  });

  it("a save made from the page that fails behind a form is said once the form closes", async () => {
    let finish: () => void = noop;
    const { user } = await show({
      [`POST ${PATH}/costs/${TAXI}/restore`]: async () => {
        await new Promise<void>((resolve) => {
          finish = resolve;
        });
        return fail("client", 409);
      },
    });
    await user.press(await screen.findByText("Activity"));
    await user.press(screen.getByRole("button", { name: "Put it back: Taxi" }));
    await user.press(screen.getByTestId("split-add-cost"));
    await act(async () => finish());
    expect(screen.queryByTestId("split-cost-form-error")).toBeNull();
    await waitFor(() => expect(field("cancel").props.accessibilityState?.disabled).not.toBe(true));
    await user.press(field("cancel"));
    expect(screen.getByTestId("split-group-alert")).toHaveTextContent(
      /^That change could not be saved\./,
    );
  });

  it("a form started again after a conflict is not started again by a later change", async () => {
    const state = server();
    const change = (updatedAt: string) => {
      state.group = { ...state.group, costs: [{ ...LISBON_COSTS[0], updatedAt }, LISBON_COSTS[1]] };
    };
    const { queryClient, user } = await show(
      {
        [`PATCH ${PATH}/costs/${DINNER}`]: () => {
          change(LATER);
          return fail("client", 412);
        },
      },
      { state },
    );
    await user.press(await screen.findByTestId(`split-cost-${DINNER}`));
    await user.press(field("submit"));
    await screen.findByText(COST_CHANGED_MEANWHILE);
    await user.clear(field("what"));
    await user.type(field("what"), "Late dinner");
    change("2026-12-21T10:00:00.000Z");
    await act(() => queryClient.invalidateQueries());
    expect(field("what").props.value).toBe("Late dinner");
  });

  it("a delete that was made is said to be done, though its answer was lost", async () => {
    const payment = { id: TAXI, from: PRIYA, to: SAM, amount: 5, date: TODAY, createdAt: LATER };
    const state = server({ payments: [payment] });
    const { user } = await show(
      {
        [`DELETE ${PATH}/costs/${DINNER}`]: () => {
          state.group = { ...state.group, costs: [LISBON_COSTS[1]] };
          return fail("unavailable", 503);
        },
        [`DELETE ${PATH}/payments/${TAXI}`]: () => {
          state.group = { ...state.group, payments: [] };
          return fail("unavailable", 503);
        },
      },
      { state },
    );
    await user.press(await screen.findByText("Payments"));
    await user.press(screen.getByRole("button", { name: "Delete payment: Priya paid you" }));
    await answer("Delete payment");
    expect(await screen.findByText("Payment deleted")).toBeOnTheScreen();
    expect(screen.queryByText(SAVE_FAILED)).toBeNull();
    await user.press(screen.getByTestId(`split-cost-${DINNER}`));
    await user.press(field("delete"));
    await answer("Delete cost");
    expect(await screen.findByText("Cost deleted")).toBeOnTheScreen();
    expect(screen.queryByText(SAVE_FAILED)).toBeNull();
    expect(screen.queryByTestId("split-sheet")).toBeNull();
  });

  it("two presses before the answer are one save", async () => {
    const { api, user } = await show({ [`POST ${PATH}/payments`]: () => ({}) });
    await user.press(await screen.findByRole("button", { name: "Mark as paid: Priya pays you" }));
    const press: () => void = screen.getByTestId("split-payment-form-submit").props.onClick;
    // Both land in the same render, so the button does not look busy to the second.
    await act(async () => {
      press();
      press();
    });
    expect(await screen.findByText("Payment recorded")).toBeOnTheScreen();
    expect(writes(api)).toHaveLength(1);
  });

  it("a save made from the page leaves alone a form opened while it was on its way", async () => {
    let finish: () => void = noop;
    const { user } = await show({
      [`POST ${PATH}/costs/${TAXI}/restore`]: () =>
        new Promise((resolve) => {
          finish = () => resolve({ cost: LISBON_COSTS[0] });
        }),
    });
    await user.press(await screen.findByText("Activity"));
    await user.press(screen.getByRole("button", { name: "Put it back: Taxi" }));
    await user.press(screen.getByTestId("split-add-cost"));
    await user.type(field("what"), "Museum");
    await act(async () => finish());
    expect(await screen.findByText("Cost put back")).toBeOnTheScreen();
    expect(field("what").props.value).toBe("Museum");
  });

  it("losing the connection keeps an open form, which saves once it is back", async () => {
    const { api, rerender, user } = await show({ [`POST ${PATH}/costs`]: () => ({}) });
    await user.press(await screen.findByTestId("split-add-cost"));
    await user.type(field("amount"), "30");
    await user.type(field("what"), "Museum");
    await rerender({ offline: true });
    expect(screen.getByText(SAVE_NEEDS_CONNECTION)).toBeOnTheScreen();
    await user.press(field("submit"));
    expect(writes(api)).toHaveLength(0);
    await rerender({ offline: false });
    expect(field("what").props.value).toBe("Museum");
    await user.press(field("submit"));
    expect(await screen.findByText("Cost added")).toBeOnTheScreen();
    await rerender({ offline: true });
    expect(screen.getByText("We could not reach Flump")).toBeOnTheScreen();
  });

  it("figures it could not read again are said to be old, and settle nothing until they are read", async () => {
    let fails = false;
    const { user } = await show({
      [`POST ${PATH}/payments`]: () => {
        fails = true;
        return {};
      },
      [`GET ${PATH}`]: () => (fails ? fail("client", 400) : LISBON),
    });
    await user.press(await screen.findByRole("button", { name: "Mark as paid: Priya pays you" }));
    await user.press(screen.getByTestId("split-payment-form-submit"));
    expect(await screen.findByText("Payment recorded")).toBeOnTheScreen();
    expect(screen.getByTestId("split-out-of-date")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Mark as paid: Priya pays you" })).toBeNull();
    expect(screen.queryByTestId("split-record-payment")).toBeNull();
    fails = false;
    await user.press(screen.getByTestId("split-read-again"));
    expect(
      await screen.findByRole("button", { name: "Mark as paid: Priya pays you" }),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId("split-out-of-date")).toBeNull();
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

  it("an answer to leaving that comes after the page has closed takes the reader nowhere", async () => {
    let finish: () => void = noop;
    const { props, unmount, user } = await show({
      [`POST ${PATH}/leave`]: () =>
        new Promise((resolve) => {
          finish = () => resolve({ groupDeleted: true });
        }),
    });
    await user.press(await screen.findByTestId("split-leave-group"));
    await answer("Delete group");
    await unmount();
    await act(async () => finish());
    expect(props.onOpenList).not.toHaveBeenCalled();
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

  describe("sharing by a link", () => {
    it("makes the link, keeps the form open with it, and sends and copies it", async () => {
      const { api, props, user } = await show(linkRoutes({ token: null }));
      expect(api.calls.some((c) => c.path.endsWith("/link"))).toBe(false);
      await user.press(await screen.findByTestId("split-share"));
      await user.press(await screen.findByTestId("split-share-form-make"));
      expect(await screen.findByText(LINK)).toBeOnTheScreen();
      expect(screen.getByText("Link made")).toBeOnTheScreen();
      expect(writes(api)).toMatchObject([{ method: "POST", path: `${PATH}/link`, body: {} }]);
      await user.press(shareButton("send"));
      expect(props.share).toHaveBeenCalledWith({
        title: "Lisbon",
        text: "Our shared costs for Lisbon",
        url: LINK,
      });
      await user.press(shareButton("copy"));
      expect(props.clipboard.copy).toHaveBeenCalledWith(LINK);
      expect(await screen.findByText("Link copied")).toBeOnTheScreen();
    });

    it("turns the link off after asking, and closes", async () => {
      const state = { token: TOKEN };
      const { api, user } = await show(linkRoutes(state));
      await user.press(await screen.findByTestId("split-share"));
      await screen.findByText(LINK);
      await user.press(shareButton("turn-off"));
      expect(writes(api)).toEqual([]);
      expect(await answer("Turn off the link")).toBe("Turn off the link?");
      expect(await screen.findByText("Link turned off")).toBeOnTheScreen();
      expect(screen.queryByTestId("split-share-form")).toBeNull();
      expect(state.token).toBeNull();
    });

    it("a link made by a try whose answer was lost is shown, and nothing is said to have failed", async () => {
      const state: { token: string | null } = { token: null };
      const { user } = await show({
        ...linkRoutes(state),
        [`POST ${PATH}/link`]: () => {
          state.token = TOKEN;
          return fail("unavailable");
        },
      });
      await user.press(await screen.findByTestId("split-share"));
      await user.press(await screen.findByTestId("split-share-form-make"));
      expect(await screen.findByText(LINK)).toBeOnTheScreen();
      expect(screen.queryByTestId("split-share-form-error")).toBeNull();
    });

    it("a link turned off by a try whose answer was lost is gone, and nothing is said to have failed", async () => {
      const state: { token: string | null } = { token: TOKEN };
      const { user } = await show({
        ...linkRoutes(state),
        [`DELETE ${PATH}/link`]: () => {
          state.token = null;
          return fail("unavailable");
        },
      });
      await user.press(await screen.findByTestId("split-share"));
      await screen.findByText(LINK);
      await user.press(shareButton("turn-off"));
      await answer("Turn off the link");
      expect(await screen.findByTestId("split-share-form-make")).toBeOnTheScreen();
      expect(screen.queryByTestId("split-share-form-error")).toBeNull();
    });

    it("says so when making it failed, and can be tried again", async () => {
      const { user } = await show({
        ...linkRoutes({ token: null }),
        [`POST ${PATH}/link`]: () => fail("server", 503),
      });
      await user.press(await screen.findByTestId("split-share"));
      await user.press(await screen.findByTestId("split-share-form-make"));
      expect(await screen.findByText(SAVE_FAILED)).toBeOnTheScreen();
      expect(shareButton("make")).toBeEnabled();
    });

    it("the link is dropped from memory once the form closes", async () => {
      const { queryClient, user } = await show(linkRoutes({ token: TOKEN }));
      await user.press(await screen.findByTestId("split-share"));
      await screen.findByText(LINK);
      await user.press(shareButton("close"));
      await waitFor(() =>
        expect(queryClient.getQueryData(queryKeys.splitGroupLink(GROUP))).toBeUndefined(),
      );
    });

    it("a link on screen can still be sent once the connection drops, but not turned off", async () => {
      const { props, rerender, user } = await show(linkRoutes({ token: TOKEN }));
      await user.press(await screen.findByTestId("split-share"));
      await screen.findByText(LINK);
      // On a phone that keeps nothing: the open form stays.
      await rerender({ offline: true });
      expect(shareButton("turn-off")).toBeDisabled();
      await user.press(shareButton("send"));
      expect(props.share).toHaveBeenCalledTimes(1);
    });

    it("is not offered in a build that has no website address", async () => {
      const { rerender } = await show();
      expect(await screen.findByTestId("split-share")).toBeOnTheScreen();
      await rerender({ webAppOrigin: null });
      expect(screen.queryByTestId("split-share")).toBeNull();
    });

    const joined = {
      people: LISBON.people.map((p) =>
        p.id === PRIYA ? { ...p, hasFlump: true, canEndAccess: true } : p,
      ),
    };
    const ACCESS = `DELETE ${PATH}/people/${PRIYA}/access`;

    it("ends the access of somebody who joined, with the version that was on the page", async () => {
      const state = server(joined);
      const { api, user } = await show(
        {
          [ACCESS]: () => {
            state.group = { ...LISBON };
            return { person: LISBON.people[1] };
          },
        },
        { state },
      );
      await user.press(await screen.findByRole("button", { name: "End access: Priya" }));
      expect(await answer("End access")).toBe("End Priya's access?");
      expect(await screen.findByText("Access ended")).toBeOnTheScreen();
      expect(writes(api)).toMatchObject([
        { method: "DELETE", path: `${PATH}/people/${PRIYA}/access`, ifMatch: `"${VERSION}"` },
      ]);
      expect(screen.queryByRole("button", { name: "End access: Priya" })).toBeNull();
    });

    it("a link read while access was being ended is read again, as ending it turned the link off", async () => {
      const state = server(joined);
      const link: { token: string | null } = { token: TOKEN };
      let end = noop as () => void;
      const ending = new Promise<void>((resolve) => {
        end = resolve;
      });
      const { user } = await show(
        {
          ...linkRoutes(link),
          [ACCESS]: async () => {
            await ending;
            link.token = null;
            state.group = { ...LISBON };
            return { person: LISBON.people[1] };
          },
        },
        { state },
      );
      await user.press(await screen.findByRole("button", { name: "End access: Priya" }));
      await answer("End access");
      await user.press(screen.getByTestId("split-share"));
      await screen.findByText(LINK);
      await act(async () => end());
      expect(await screen.findByTestId("split-share-form-make")).toBeOnTheScreen();
      expect(screen.queryByText(LINK)).toBeNull();
    });

    it("a question about somebody who is out already does not come back when a name is joined again", async () => {
      const state = server(joined);
      const { queryClient, user } = await show({}, { state });
      await user.press(await screen.findByRole("button", { name: "End access: Priya" }));
      const asked = jest.mocked(Alert.alert).mock.calls.length;
      const readAgain = () =>
        act(() => queryClient.invalidateQueries({ queryKey: queryKeys.splitGroup(GROUP) }));
      state.group = { ...LISBON };
      await readAgain();
      state.group = { ...LISBON, ...joined };
      await readAgain();
      expect(await screen.findByRole("button", { name: "End access: Priya" })).toBeOnTheScreen();
      expect(Alert.alert).toHaveBeenCalledTimes(asked);
    });

    it("says so when that person changed since, rather than ending somebody else's access", async () => {
      const { user } = await show(
        { [ACCESS]: () => fail("client", 412) },
        { state: server(joined) },
      );
      await user.press(await screen.findByRole("button", { name: "End access: Priya" }));
      await answer("End access");
      expect(await screen.findByText(CONFLICT_MESSAGE)).toBeOnTheScreen();
      expect(screen.getByRole("button", { name: "End access: Priya" })).toBeOnTheScreen();
    });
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
    const moved = {
      ...LISBON_ACTIVITY[0],
      id: PRIYA,
      kind: "costChanged",
      changed: ["pinned", "amount"],
    };
    const state = server({}, [newer, moved, ...LISBON_ACTIVITY]);
    const { user } = await show({}, { state });
    await user.press(await screen.findByText("Activity"));
    const list = within(screen.getByTestId("split-activity"));
    expect(list.getByText("You deleted Taxi, £12.50")).toBeOnTheScreen();
    expect(list.queryByTestId(`split-activity-${TOM}`)).toBeNull();
    expect(list.getByTestId(`split-activity-${PRIYA}`)).toBeOnTheScreen();
  });

  it("reads a cost split in a way this version does not know by what each person's part is", async () => {
    const [dinner, flat] = LISBON_COSTS;
    const costs: Array<unknown> = [{ ...dinner, method: "percent" }, flat];
    await show({ [`GET ${PATH}`]: () => ({ ...LISBON, costs }) });
    expect(await screen.findByText("Dinner")).toBeOnTheScreen();
    expect(screen.getByLabelText("You are owed, £35.00, Your cost is £55.00.")).toBeTruthy();
  });

  it("says the group is not here when it is gone, even with its figures still held", async () => {
    let gone = false;
    const { props, queryClient, unmount, user } = await show({
      [`GET ${PATH}`]: () => (gone ? fail("not-found", 404) : LISBON),
    });
    await screen.findByText("Dinner");
    gone = true;
    await act(() => queryClient.invalidateQueries());
    expect(await screen.findByText("This group is not here")).toBeOnTheScreen();
    expect(screen.queryByText("Dinner")).toBeNull();
    await user.press(screen.getByTestId("split-group-gone-back"));
    expect(props.onOpenList).toHaveBeenCalledTimes(1);
    // The list lost it while this page was open: closing the page drops its people's names.
    queryClient.setQueryData(queryKeys.splitGroups(), []);
    expect(queryClient.getQueryData(queryKeys.splitGroup(GROUP))).toBeDefined();
    await unmount();
    expect(queryClient.getQueryData(queryKeys.splitGroup(GROUP))).toBeUndefined();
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
          webAppOrigin={WEB}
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

/** The group as last read, with `saved` already kept on the phone. */
async function away(
  saved: ReadonlyArray<QueuedEdit> = [],
  {
    offline = true,
    routes = {},
    group = LISBON,
  }: {
    offline?: boolean;
    routes?: Parameters<typeof fakeApi>[0];
    group?: SplitGroupResponse;
  } = {},
) {
  const state = { group };
  const phone = memoryOutboxDevice(saved);
  const queryClient = testQueryClient();
  queryClient.setQueryData(queryKeys.splitGroup(GROUP), { group, activity: LISBON_ACTIVITY });
  const api = fakeApi({
    [`GET ${PATH}`]: () => state.group,
    [`GET ${PATH}/activity`]: () => ({ activity: LISBON_ACTIVITY }),
    ...routes,
  });
  const page = (isOffline: boolean) =>
    withApi(
      <OutboxProvider
        device={phone.device}
        api={api.client}
        queryClient={queryClient}
        offline={isOffline}
      >
        <SplitGroup
          webAppOrigin={WEB}
          id={GROUP}
          now={now}
          offline={isOffline}
          onRetry={noop}
          onSignOut={noop}
          onOpenList={noop}
        />
      </OutboxProvider>,
      api.client,
      queryClient,
    ).ui;
  const view = await render(page(offline));
  await screen.findByText("Dinner");
  return {
    api,
    phone,
    queryClient,
    state,
    user: userEvent.setup(),
    goOnline: () => view.rerender(page(false)),
  };
}

describe("SplitGroup with no signal, on a phone that keeps costs to send later", () => {
  beforeEach(() => {
    jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
  });
  afterEach(() => jest.restoreAllMocks());

  const tram = /^Tram, 22 Dec 2026, paid by you · Not sent yet, £12\.00, Your part £4\.00$/;

  it("adds a cost, which counts at once and is marked, and sends nothing", async () => {
    const { api, phone, user } = await away();
    await user.press(screen.getByTestId("split-add-cost"));
    expect(screen.getByText(OFFLINE_EDITS.formNote)).toBeOnTheScreen();
    await user.type(field("amount"), "12");
    await user.type(field("what"), "Tram");
    await user.press(field("submit"));
    expect(await screen.findByText(OFFLINE_EDITS.kept)).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: tram })).toBeOnTheScreen();
    // Worked by hand beside the fixture: 35.00 and 8.00 more; 55.00 and 4.00 more.
    expect(screen.getByLabelText("You are owed, £43.00, Your cost is £59.00.")).toBeTruthy();
    expect(phone.saved().map((e) => [e.kind, e.body.what, e.body.group])).toEqual([
      ["splitCost.add", "Tram", GROUP],
    ]);
    expect(api.calls).toEqual([]);
  });

  it("offers only what works: no payments, people or group changes, and no saved cost to change", async () => {
    await away([], {
      group: {
        ...LISBON,
        payments: [{ id: TAXI, from: PRIYA, to: SAM, amount: 5, date: TODAY, createdAt: LATER }],
      },
    });
    const user = userEvent.setup();
    await user.press(screen.getByText("Activity"));
    await user.press(screen.getByText("Payments"));
    const names = new Set(
      screen.getAllByRole("button").map((b) => String(b.props.accessibilityLabel)),
    );
    expect(names).toEqual(new Set(["Add a cost", "Payments", "Activity"]));
  });

  it("a cost not sent yet can be corrected and deleted here, as nobody else has it", async () => {
    const { api, phone, user } = await away([keptCostEdit()]);
    await user.press(await screen.findByRole("button", { name: tram }));
    await user.clear(field("amount"));
    await user.type(field("amount"), "15");
    await user.press(field("submit"));
    expect(await screen.findByText(OFFLINE_EDITS.kept)).toBeOnTheScreen();
    expect(phone.saved().map((e) => [e.target, e.body.amount])).toEqual([[TRAM, 15]]);
    await user.press(screen.getByRole("button", { name: /^Tram, .*£15\.00/ }));
    await user.press(field("delete"));
    expect(jest.mocked(Alert.alert).mock.calls.at(-1)?.[1]).toBe(SPLIT_PHONE.deleteKept);
    await answer("Delete cost");
    expect(await screen.findByText("Cost deleted")).toBeOnTheScreen();
    expect(screen.queryByText("Tram")).toBeNull();
    expect(phone.saved()).toEqual([]);
    expect(api.calls).toEqual([]);
  });

  it("turned down while its form is open: the form closes, and nobody is said to have deleted it", async () => {
    const { api, goOnline, phone, user } = await away([keptCostEdit()], {
      routes: { [`POST ${PATH}/costs`]: () => fail("client", 409) },
    });
    await user.press(await screen.findByRole("button", { name: tram }));
    await goOnline();
    await waitFor(() => expect(writes(api)).toHaveLength(1));
    await waitFor(() => expect(screen.queryByTestId("split-sheet")).toBeNull());
    expect(phone.saved().map((e) => e.check?.reason)).toEqual(["refused"]);
    expect(screen.queryByText(GONE)).toBeNull();
  });

  it("the group's currency changed while its form was open: nothing is relabelled", async () => {
    const { phone, queryClient, user } = await away([keptCostEdit()]);
    await user.press(await screen.findByRole("button", { name: tram }));
    await act(async () => {
      queryClient.setQueryData(queryKeys.splitGroup(GROUP), {
        group: { ...LISBON, currency: "EUR", costs: [] },
        activity: [],
      });
    });
    await waitFor(() => expect(screen.queryByText("Tram")).toBeNull());
    expect(phone.saved().map((e) => [e.body.currency, e.body.amount])).toEqual([["GBP", 12]]);
  });

  it("one that may have reached Flump cannot be changed until its answer is known", async () => {
    await away([keptCostEdit({ sentAt: 1 })]);
    expect(await screen.findByText("Tram")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: tram })).toBeNull();
  });

  it("sent while its form is open: what is typed then is a correction to the cost Flump has", async () => {
    const saved = {
      ...LISBON_COSTS[1],
      id: TRAM,
      what: "Tram",
      createdAt: LATER,
      updatedAt: LATER,
    };
    const { api, goOnline, state, user } = await away([keptCostEdit()], {
      routes: {
        [`POST ${PATH}/costs`]: () => {
          state.group = { ...LISBON, costs: [saved, ...LISBON.costs] };
          return { cost: saved };
        },
        [`PATCH ${PATH}/costs/${TRAM}`]: () => ({ cost: saved }),
      },
    });
    await user.press(await screen.findByRole("button", { name: tram }));
    await user.type(field("what"), " home");
    await goOnline();
    await waitFor(() => expect(writes(api)).toHaveLength(1));
    expect(field("what").props.value).toBe("Tram home");
    await waitFor(() => expect(reads(api)).toBeGreaterThan(0));
    await user.press(field("submit"));
    expect(await screen.findByText("Cost saved")).toBeOnTheScreen();
    expect(writes(api).at(-1)).toMatchObject({
      method: "PATCH",
      ifMatch: `"${LATER}"`,
      body: { what: "Tram home" },
    });
  });

  it("online with Flump out of reach, a cost is kept too, as one that may have arrived", async () => {
    const { phone, user } = await away([], {
      offline: false,
      routes: { [`POST ${PATH}/costs`]: () => fail("unavailable") },
    });
    await user.press(screen.getByTestId("split-add-cost"));
    await user.type(field("amount"), "12");
    await user.type(field("what"), "Tram");
    await user.press(field("submit"));
    expect(await screen.findByText(OFFLINE_EDITS.kept)).toBeOnTheScreen();
    expect(phone.saved()).toEqual([
      expect.objectContaining({ kind: "splitCost.add", sentAt: expect.any(Number) }),
    ]);
  });

  it("one Flump turned down is not counted, and nobody is asked to pay for it", async () => {
    await away([keptCostEdit({ check: { reason: "refused", kind: "client" } })]);
    await screen.findByText("Dinner");
    expect(screen.queryByText("Tram")).toBeNull();
    expect(screen.getByLabelText("You are owed, £35.00, Your cost is £55.00.")).toBeTruthy();
  });

  it("online with a cost still waiting, no payment is offered for it until it is there", async () => {
    await away([keptCostEdit()], {
      offline: false,
      routes: { [`POST ${PATH}/costs`]: () => fail("unavailable") },
    });
    expect(await screen.findByText("Tram")).toBeOnTheScreen();
    expect(screen.getByLabelText("Priya pays you, £9.00")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Mark as paid: Priya pays you" })).toBeNull();
  });
});

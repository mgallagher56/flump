import type { BusinessOverviewResponse } from "@flump/api-contract";
import { act, render, screen, userEvent, waitFor } from "@testing-library/react-native";
import { Alert, Platform } from "react-native";
import { ApiProvider } from "../../data/ApiProvider";
import { ACME, HOSTING, NO_BUSINESS, TODAY, VERSION } from "../../data/businessTestData";
import { fail, fakeApi, testQueryClient, withApi } from "../../data/fakeApi";
import { refreshControl } from "../../testing/refresh";
import { viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { Business } from "./Business";
import type { BusinessPageName } from "./Business";

const noop = () => undefined;
const now = () => new Date(`${TODAY}T12:00:00.000Z`);
const LATER = "2026-12-20T12:00:00.000Z";
const FAILED = "We could not save that. Check your connection and try again.";
const UPDATE = `PATCH /business/costs/${HOSTING}`;
const REMOVE = `DELETE /business/costs/${HOSTING}`;
const down = () => fail("unavailable", 503);
const without = { ...ACME, costs: ACME.costs.filter((c) => c.id !== HOSTING) };

const page = (offline: boolean) => (
  <Business
    page="costs"
    offline={offline}
    onRetry={noop}
    onSignOut={noop}
    onOpenPage={noop}
    webAppOrigin={null}
    now={now}
  />
);

let held: BusinessOverviewResponse;
beforeEach(() => {
  held = ACME;
});

async function show(
  routes: Parameters<typeof fakeApi>[0] = {},
  offline = false,
  page: BusinessPageName = "costs",
) {
  const api = fakeApi({
    "GET /user-profile": () => ({ currency: "GBP" }),
    "GET /business": () => held,
    ...routes,
  });
  const props = {
    page,
    offline,
    onRetry: jest.fn(),
    onSignOut: jest.fn(),
    onOpenPage: jest.fn(),
    webAppOrigin: "https://app.example",
    now,
  };
  const tree = withApi(<Business {...props} />, api.client);
  await render(tree.ui);
  const sent = () => api.calls.filter((c) => c.method !== "GET");
  return { api, props, sent, user: userEvent.setup() };
}
type User = Awaited<ReturnType<typeof show>>["user"];

const form = (name: string) => screen.getByTestId(`business-cost-form-${name}`);
const add = async (user: User, name = "Domain") => {
  await user.press(await screen.findByTestId("business-add-cost"));
  await user.type(form("name"), name);
  await user.type(form("amount"), "5");
};
const openHosting = async (user: User) =>
  user.press(await screen.findByTestId(`business-cost-${HOSTING}`));

/** Presses a button of the system question last asked, and says what it asked. */
async function answerQuestion(button: string) {
  const [title, , buttons] = jest.mocked(Alert.alert).mock.calls.at(-1) ?? [];
  await act(async () => {
    buttons?.find((b) => b.text === button)?.onPress?.();
  });
  return title;
}

describe("Business", () => {
  beforeEach(() => {
    jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
  });
  afterEach(() => jest.restoreAllMocks());

  it("shows each cost under its status", async () => {
    const { user } = await show();
    expect(
      await screen.findByRole("button", {
        name: "Hosting, Paid to Railway, next due 3 Jan 2027, £4.60, a month",
      }),
    ).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Usage, Varies, pay as you go" })).toBeOnTheScreen();
    expect(screen.getByText("App store")).toBeOnTheScreen();
    expect(screen.queryByText("Old host")).toBeNull();
    await user.press(screen.getByText("Ended costs"));
    expect(screen.getByText("Old host")).toBeOnTheScreen();
  });

  it("shows Home the year's figure, what is owed back and what is due next, not every cost", async () => {
    await show({}, false, "home");
    // (4.60 + 60% of 180.00) x 12 + 103.40 = 1,454.60.
    expect(await screen.findByText("£1,454.60")).toBeOnTheScreen();
    expect(screen.getByText("£121.22 a month, from 3 costs")).toBeOnTheScreen();
    expect(screen.getByRole("header", { name: "Owed back to you" })).toBeOnTheScreen();
    expect(screen.getByRole("header", { name: "Coming up" })).toBeOnTheScreen();
    expect(screen.getByText("Hosting")).toBeOnTheScreen();
    // Paid as it is used, so it has no date to come.
    expect(screen.queryByText("Usage")).toBeNull();
    expect(screen.queryByText("App store")).toBeNull();
    expect(screen.queryByRole("header", { name: "All payments" })).toBeNull();
  });

  it("lines the older payments' control up with the payments above it", async () => {
    const [paid] = ACME.payments;
    if (!paid) {
      throw new Error("the test business has no payments");
    }
    // Eight show, so nine leave one behind the control.
    held = {
      ...ACME,
      payments: Array.from({ length: 9 }, (_, i) => ({
        ...paid,
        id: `${paid.id.slice(0, -1)}${i}`,
      })),
    };
    await show({}, false, "payments");
    const control = await screen.findByTestId("business-older-payments-toggle");
    expect(viewStyle(control.props.style).paddingHorizontal).toBe(16);
  });

  it("names the business the first time, with no version", async () => {
    held = NO_BUSINESS;
    const { sent, user } = await show({
      "PUT /business": () => {
        held = { ...ACME, costs: [], payments: [] };
        return { business: ACME.business };
      },
    });
    await user.press(await screen.findByTestId("business-start"));
    await user.type(screen.getByTestId("business-name-form-name"), "Acme Ltd");
    await user.press(screen.getByTestId("business-name-form-submit"));
    expect(await screen.findByText("No active costs")).toBeOnTheScreen();
    expect(screen.getByText("Name saved")).toBeOnTheScreen();
    expect(sent()).toMatchObject([{ method: "PUT", body: { name: "Acme Ltd" } }]);
    expect(sent()[0]?.ifMatch).toBeUndefined();
  });

  it("keeps an add's key from one page of the business to another", async () => {
    const routes = { "POST /business/costs": down };
    const first = await show(routes);
    await add(first.user);
    await first.user.press(form("submit"));
    await screen.findByText(FAILED);
    await screen.unmount();
    const second = await show({ "POST /business/costs": () => ({ cost: ACME.costs[0] }) });
    await add(second.user);
    await second.user.press(form("submit"));
    await screen.findByText("Cost added");
    const keyOf = (sent: ReturnType<typeof first.sent>) => sent[0]?.idempotencyKey;
    expect(keyOf(first.sent())).toBeTruthy();
    expect(keyOf(second.sent())).toBe(keyOf(first.sent()));
  });

  it("keeps an add's key through lost answers and a new form, until Flump has answered", async () => {
    let answer: () => object = down;
    const { sent, user } = await show({ "POST /business/costs": () => answer() });
    await add(user);
    await user.press(form("submit"));
    expect(await screen.findByText(FAILED)).toBeOnTheScreen();
    await user.press(form("cancel"));
    await add(user, "Other");
    expect(screen.queryByText(FAILED)).toBeNull();
    answer = () => fail("client", 422);
    await user.press(form("submit"));
    expect(await screen.findByText(/may already be in your costs/)).toBeOnTheScreen();
    answer = down;
    await user.press(form("submit"));
    expect(await screen.findByText(FAILED)).toBeOnTheScreen();
    answer = () => ({ cost: ACME.costs[0] });
    await user.press(form("submit"));
    expect(await screen.findByText("Cost added")).toBeOnTheScreen();
    const [first, second, third, fourth] = sent().map((c) => c.idempotencyKey);
    expect(first).toBeTruthy();
    expect(second).toBe(first);
    expect(third).not.toBe(first);
    expect(fourth).toBe(third);
  });

  it("two presses before the answer send one add", async () => {
    const { sent, user } = await show({ "POST /business/costs": () => ({ cost: ACME.costs[0] }) });
    await add(user);
    const press: () => void = form("submit").props.onClick;
    await act(async () => {
      press();
      press();
    });
    expect(await screen.findByText("Cost added")).toBeOnTheScreen();
    expect(sent()).toHaveLength(1);
  });

  it("keeps what was typed when the cost was changed somewhere else, and saves over the latest", async () => {
    let first = true;
    const { sent, user } = await show({
      [UPDATE]: () => {
        if (!first) {
          return { cost: ACME.costs[0] };
        }
        first = false;
        const costs = ACME.costs.map((c) => (c.id === HOSTING ? { ...c, updatedAt: LATER } : c));
        held = { ...ACME, costs };
        return fail("client", 412);
      },
    });
    await openHosting(user);
    await user.type(form("notes"), "For the site");
    await user.press(form("submit"));
    expect(await screen.findByText(/changed somewhere else/)).toBeOnTheScreen();
    expect(form("notes").props.value).toBe("For the site");
    await user.press(form("submit"));
    expect(await screen.findByText("Cost saved")).toBeOnTheScreen();
    expect(sent().map((c) => c.ifMatch)).toEqual([`"${VERSION}"`, `"${LATER}"`]);
  });

  it("says so when the open cost was deleted somewhere else", async () => {
    const { user } = await show({
      [UPDATE]: () => {
        held = without;
        return fail("client", 404);
      },
    });
    await openHosting(user);
    await user.press(form("submit"));
    expect(await screen.findByTestId("business-gone")).toBeOnTheScreen();
    expect(screen.queryByTestId("business-sheet")).toBeNull();
  });

  it.each([
    ["answered", () => ({})],
    ["answered as gone already", () => fail("client", 404)],
    ["whose answer was lost", down],
  ])("asks before a delete, and says it is done when %s", async (_name, answer) => {
    const { user } = await show({
      [REMOVE]: () => {
        held = without;
        return answer();
      },
    });
    await openHosting(user);
    await user.press(form("delete"));
    expect(await answerQuestion("Cancel")).toBe("Delete Hosting?");
    await user.press(form("delete"));
    await answerQuestion("Delete cost");
    expect(await screen.findByText("Cost deleted")).toBeOnTheScreen();
    expect(screen.queryByText("Hosting")).toBeNull();
    expect(screen.queryByTestId("business-gone")).toBeNull();
  });

  it("keeps the typed name when it was changed somewhere else, and saves over the latest", async () => {
    let first = true;
    const { sent, user } = await show(
      {
        "PUT /business": () => {
          if (!first) {
            return { business: ACME.business };
          }
          first = false;
          held = { ...ACME, business: { ...ACME.business, name: "Beta", updatedAt: LATER } };
          return fail("client", 412);
        },
      },
      false,
      "home",
    );
    await user.press(await screen.findByTestId("business-edit-name"));
    await user.type(screen.getByTestId("business-name-form-name"), " 2");
    await user.press(screen.getByTestId("business-name-form-submit"));
    expect(await screen.findByText(/changed somewhere else/)).toBeOnTheScreen();
    expect(screen.getByTestId("business-name-form-name").props.value).toBe("Acme Ltd 2");
    await user.press(screen.getByTestId("business-name-form-submit"));
    expect(await screen.findByText("Name saved")).toBeOnTheScreen();
    expect(sent().map((c) => c.ifMatch)).toEqual([`"${VERSION}"`, `"${LATER}"`]);
  });

  it("shows the last figures as out of date when a read after a save fails", async () => {
    let fails = false;
    const { user } = await show({
      "GET /business": () => (fails ? fail("client", 400) : ACME),
      "POST /business/costs": () => {
        fails = true;
        return { cost: ACME.costs[0] };
      },
    });
    await add(user);
    await user.press(form("submit"));
    expect(await screen.findByTestId("business-out-of-date")).toBeOnTheScreen();
    expect(screen.getByText("Hosting")).toBeOnTheScreen();
    fails = false;
    await user.press(screen.getByTestId("business-read-again"));
    await waitFor(() => expect(screen.queryByTestId("business-out-of-date")).toBeNull());
  });

  it("keeps an open form when the connection goes, then says it is offline once it closes", async () => {
    const api = fakeApi({ "GET /user-profile": () => ({}), "GET /business": () => ACME });
    const queryClient = testQueryClient();
    const tree = await render(withApi(page(false), api.client, queryClient).ui);
    const user = userEvent.setup();
    await add(user);
    const os = jest.replaceProperty(Platform, "OS", "android");
    await tree.rerender(withApi(page(true), api.client, queryClient).ui);
    expect(form("name").props.value).toBe("Domain");
    expect(form("offline")).toBeOnTheScreen();
    expect(refreshControl()?.enabled).toBe(false);
    os.restore();
    await user.press(form("cancel"));
    expect(screen.getByText(/You are still signed in/)).toBeOnTheScreen();
  });

  it("offers Try again when the read fails, never an empty page", async () => {
    let fails = true;
    const { user } = await show({
      "GET /business": () => (fails ? fail("client", 400) : ACME),
    });
    await screen.findByText("We could not load your business");
    fails = false;
    await user.press(screen.getByTestId("business-retry"));
    expect(await screen.findByText("Hosting")).toBeOnTheScreen();
  });

  it("reads nothing with no connection, and says so", async () => {
    const { api } = await show({}, true);
    expect(screen.getByText(/You are still signed in/)).toBeOnTheScreen();
    await waitFor(() => expect(api.calls.some((c) => c.path === "/business")).toBe(false));
  });

  it("reads a newer backend's extra fields as if they were not there", async () => {
    await show({
      "GET /business": () => ({
        ...ACME,
        costs: ACME.costs.map((c) => ({
          ...c,
          colour: "teal",
          original: c.original && { ...c.original, asOf: "2026-12-20" },
        })),
        more: 1,
      }),
    });
    expect(await screen.findByText("Hosting")).toBeOnTheScreen();
  });

  it("holds at 200% text", async () => {
    const api = fakeApi({
      "GET /user-profile": () => ({ currency: "GBP" }),
      "GET /business": () => ACME,
    });
    await expectHoldsAtDoubleText(
      <ApiProvider client={api.client} queryClient={testQueryClient()}>
        {page(false)}
      </ApiProvider>,
      { ready: async () => void (await screen.findByText("Hosting")) },
    );
  });
});

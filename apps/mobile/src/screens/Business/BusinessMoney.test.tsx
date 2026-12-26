import type { BusinessOverviewResponse } from "@flump/api-contract";
import { act, render, screen, userEvent } from "@testing-library/react-native";
import { Alert } from "react-native";
import { SessionProvider } from "../../auth/SessionProvider";
import { ApiProvider } from "../../data/ApiProvider";
import { ACME, SALES, TAX_RETURN, TODAY, VERSION } from "../../data/businessTestData";
import { fail, fakeApi, testQueryClient, withApi } from "../../data/fakeApi";
import { fakeApp } from "../../testing/fakeAppSession";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { Business } from "./Business";
import type { BusinessPageName } from "./Business";

const LATER = "2026-12-20T12:00:00.000Z";
const FAILED = "We could not save that. Check your connection and try again.";
const READY = {
  home: "Balance today",
  "money-in": "App sales",
  dates: "Confirmation statement",
};
const down = () => fail("unavailable", 503);

let held: BusinessOverviewResponse;
beforeEach(() => {
  held = ACME;
  jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
});
afterEach(() => jest.restoreAllMocks());

async function show(page: BusinessPageName, routes: Parameters<typeof fakeApi>[0] = {}) {
  const api = fakeApi({
    "GET /user-profile": () => ({ currency: "GBP" }),
    "GET /business": () => held,
    ...routes,
  });
  const onOpenPage = jest.fn();
  const app = fakeApp();
  const tree = withApi(
    <SessionProvider app={app.app}>
      <Business
        page={page}
        offline={false}
        onRetry={jest.fn()}
        onSignOut={jest.fn()}
        onOpenPage={onOpenPage}
        webAppOrigin={null}
        now={() => new Date(`${TODAY}T12:00:00.000Z`)}
      />
    </SessionProvider>,
    api.client,
  );
  await render(tree.ui);
  const sent = () => api.calls.filter((c) => c.method !== "GET");
  return { app, onOpenPage, sent, user: userEvent.setup() };
}
type User = Awaited<ReturnType<typeof show>>["user"];
const at = (id: string) => screen.getByTestId(id);

async function confirmDelete() {
  const [title, , buttons] = jest.mocked(Alert.alert).mock.calls.at(-1) ?? [];
  await act(async () => {
    buttons?.at(-1)?.onPress?.();
  });
  return title;
}

async function typeDue(user: User) {
  await user.type(at("business-date-form-due-day"), "7");
  await user.type(at("business-date-form-due-month"), "2");
  await user.type(at("business-date-form-due-year"), "2027");
}

describe("the business's dates, money in and bank balance", () => {
  it("shows Home what is in the bank, how long it lasts and the next dates, passed ones first", async () => {
    const { onOpenPage, user } = await show("home");
    expect(
      await screen.findByLabelText("Balance today, You typed £1,000.00 for 1 Dec 2026, £1,695.60"),
    ).toBeOnTheScreen();
    expect(at("business-balance-months").props.accessibilityLabel).toMatch(/, 8\.7 months$/);
    const names = screen
      .getAllByRole("button", { name: /^Mark as done: / })
      .map((button) => String(button.props.accessibilityLabel));
    expect(names).toEqual([
      "Mark as done: Company Tax Return",
      "Mark as done: Confirmation statement",
    ]);
    await user.press(at("business-see-dates"));
    await user.press(at("business-see-money-in"));
    expect(onOpenPage.mock.calls).toEqual([["dates"], ["money-in"]]);
  });

  it("shares a year for the accountant, and offers it only once there is something in it", async () => {
    const { app, user } = await show("home");
    await user.press(await screen.findByRole("button", { name: "Get a year pack" }));
    await user.press(at("business-year-form-submit"));
    expect(app.accountData.yearPack).toHaveBeenCalledWith({ from: "2025-12-01", to: "2026-11-30" });
    expect(at("business-year-form-outcome")).toBeOnTheScreen();
    await user.press(at("business-year-form-cancel"));
    expect(screen.queryByTestId("business-year-form")).toBeNull();
    await screen.unmount();
    held = { ...ACME, payments: [], moneyIn: [] };
    await show("home");
    expect(await screen.findByText("Balance today")).toBeOnTheScreen();
    expect(screen.queryByTestId("business-year-open")).toBeNull();
  });

  it("says what is recorded, and each month's in and out", async () => {
    await show("money-in");
    expect(
      await screen.findByRole("button", { name: "App sales, 10 Dec 2026, sales, £200.20" }),
    ).toBeOnTheScreen();
    // Paid in December: hosting 4.60 and half of 9.60. 200.20 - 9.40 = 190.80.
    expect(
      screen.getByLabelText(
        "December 2026, £200.20 in and £9.40 out, with £500.00 put in by its owners or directors, £190.80, more in than out",
      ),
    ).toBeOnTheScreen();
  });

  it("starts from one of the common dates, and gives the next add a new key", async () => {
    held = { ...ACME, dates: [] };
    const { sent, user } = await show("dates", {
      "POST /business/dates": () => ({ date: TAX_RETURN }),
    });
    await user.press(await screen.findByRole("button", { name: "Add VAT Return" }));
    expect(at("business-date-form-name").props.value).toBe("VAT Return");
    await typeDue(user);
    await user.press(at("business-date-form-submit"));
    expect(await screen.findByText("Date added")).toBeOnTheScreen();
    await user.press(at("business-add-date"));
    await user.type(at("business-date-form-name"), "Other");
    await typeDue(user);
    await user.press(at("business-date-form-submit"));
    expect(await screen.findByText("Date added")).toBeOnTheScreen();
    const [first, second] = sent();
    expect(first?.body).toMatchObject({
      name: "VAT Return",
      dueOn: "2027-02-07",
      repeats: "quarterly",
    });
    expect(first?.idempotencyKey).toBeTruthy();
    expect(second?.idempotencyKey).toBeTruthy();
    expect(second?.idempotencyKey).not.toBe(first?.idempotencyKey);
  });

  it("marks a date as done over the latest when it was changed somewhere else", async () => {
    let first = true;
    const { sent, user } = await show("dates", {
      [`PATCH /business/dates/${TAX_RETURN.id}`]: () => {
        if (!first) {
          return { date: TAX_RETURN };
        }
        first = false;
        const latest = {
          ...TAX_RETURN,
          name: "Tax return",
          notes: "Ask Sam",
          repeats: "quarterly" as const,
          updatedAt: LATER,
        };
        held = { ...ACME, dates: [latest] };
        return fail("client", 412);
      },
    });
    await user.press(
      await screen.findByRole("button", { name: "Mark as done: Company Tax Return" }),
    );
    await user.press(at("business-done-form-submit"));
    expect(await screen.findByText(/changed somewhere else/)).toBeOnTheScreen();
    await user.press(at("business-done-form-submit"));
    expect(await screen.findByText("Date saved")).toBeOnTheScreen();
    expect(sent().map((c) => c.ifMatch)).toEqual([`"${VERSION}"`, `"${LATER}"`]);
    expect(sent()[1]?.body).toEqual({
      name: "Tax return",
      notes: "Ask Sam",
      repeats: "quarterly",
      dueOn: "2027-03-20",
      doneOn: TODAY,
    });
  });

  it("asks before money in is deleted, and says so when the answer was lost but it went", async () => {
    const { user } = await show("money-in", {
      [`DELETE /business/money-in/${SALES.id}`]: () => {
        held = { ...ACME, moneyIn: [] };
        return down();
      },
    });
    await user.press(await screen.findByTestId(`business-money-in-${SALES.id}`));
    await user.press(at("business-money-in-form-delete"));
    expect(await confirmDelete()).toBe("Delete App sales?");
    expect(await screen.findByText("Money in deleted")).toBeOnTheScreen();
    expect(screen.queryByTestId("business-sheet")).toBeNull();
    expect(at("business-no-money-in")).toBeOnTheScreen();
  });

  it("says so when the open date was deleted somewhere else", async () => {
    const { user } = await show("dates", {
      [`PATCH /business/dates/${TAX_RETURN.id}`]: () => {
        held = { ...ACME, dates: [] };
        return fail("client", 404);
      },
    });
    await user.press(await screen.findByTestId(`business-date-${TAX_RETURN.id}`));
    await user.press(at("business-date-form-submit"));
    expect(await screen.findByText(/^That date was deleted somewhere else/)).toBeOnTheScreen();
  });

  it("saves the balance with the business's version, and keeps it typed when that fails", async () => {
    let answer: () => object = down;
    const { sent, user } = await show("home", { "PUT /business/balance": () => answer() });
    await user.press(await screen.findByTestId("business-balance-open"));
    await user.type(at("business-balance-form-amount"), "250");
    await user.press(at("business-balance-form-submit"));
    expect(await screen.findByText(FAILED)).toBeOnTheScreen();
    answer = () => ({ business: ACME.business });
    await user.press(at("business-balance-form-submit"));
    expect(await screen.findByText("Balance saved")).toBeOnTheScreen();
    expect(sent()).toHaveLength(2);
    expect(sent()[1]).toMatchObject({
      ifMatch: `"${VERSION}"`,
      body: { balance: { amount: 250, date: TODAY } },
    });
  });

  it.each(["home", "money-in", "dates"] as const)("holds at 200%% text: %s", async (page) => {
    const api = fakeApi({
      "GET /user-profile": () => ({ currency: "GBP" }),
      "GET /business": () => ACME,
    });
    await expectHoldsAtDoubleText(
      <ApiProvider client={api.client} queryClient={testQueryClient()}>
        <Business
          page={page}
          offline={false}
          onRetry={jest.fn()}
          onSignOut={jest.fn()}
          onOpenPage={jest.fn()}
          webAppOrigin={null}
          now={() => new Date(`${TODAY}T12:00:00.000Z`)}
        />
      </ApiProvider>,
      { ready: async () => void (await screen.findByText(READY[page])) },
    );
  });
});

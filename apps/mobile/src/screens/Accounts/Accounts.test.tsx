import {
  act,
  fireEvent,
  render,
  screen,
  userEvent,
  waitFor,
  within,
} from "@testing-library/react-native";
import { createRef, useImperativeHandle, useState } from "react";
import { Linking, StyleSheet } from "react-native";
import { fail, fakeApi, withApi } from "../../data/fakeApi";
import { HOMEOWNER, personaHousehold, RENTER } from "../../features/accounts/accountsTestData";
import { household, NOW, routes } from "../../features/check-in/checkInTestData";
import { ShellContext } from "../../navigation/shell";
import { fingerOn } from "../../testing/drag";
import { stringProp } from "../../testing/hostTree";
import { pageActionsProbe } from "../../testing/pageActions";
import { gridLines } from "../../testing/pageGrid";
import { layOutScreen } from "../../testing/pageWidth";
import { refreshControl } from "../../testing/refresh";
import { HideAmountsChoiceContext } from "../../theme/hideAmounts";
import { Accounts } from "./Accounts";

const OFFLINE_SHELL = { offline: true } as never;

async function accounts(
  api: ReturnType<typeof fakeApi>,
  notice: string | null = null,
  offline = false,
) {
  const props = {
    onSignOut: jest.fn(),
    onOpenAccount: jest.fn(),
    onUpdateBalance: jest.fn(),
    onEditAccount: jest.fn(),
    onAddAccount: jest.fn(),
    onAddEstimate: jest.fn(),
    onOpenHistory: jest.fn(),
    onOpenCheckIn: jest.fn(),
    onChangeWhatCounts: jest.fn(),
    onOpenSavings: jest.fn(),
  };
  const probe = pageActionsProbe();
  const { ui } = withApi(
    probe.wrap(
      <ShellContext.Provider value={offline ? OFFLINE_SHELL : null}>
        <Accounts {...props} marketingOrigin="https://m.test.invalid" notice={notice} now={NOW} />
      </ShellContext.Provider>,
    ),
    api.client,
  );
  await render(ui);
  return { ...props, probe };
}

/** The button that opens the total you own's working. */
const ownTotalWorking = () =>
  screen.getByRole("button", { name: "How total you own is worked out" });

const settle = () => act(async () => jest.advanceTimersByTimeAsync(0));

/** The rows of one group, as a screen reader hears them. */
const rowsIn = (group: string) =>
  within(screen.getByTestId(group))
    .getAllByRole("link")
    .map((r) => stringProp(r, "accessibilityLabel"));

// The first render in a file loads and transforms React Native's components and the engine, which
// on a cold CI cache took more than the first test's 5 s (as CheckIn, run 45850948864). Rendered
// once here, with its own time, each test's 5 s covers only its own work.
beforeAll(async () => {
  await accounts(fakeApi(routes(household())));
  await screen.findByTestId("accounts-hero");
  screen.unmount();
}, 30_000);

const swipe = async (id: string) => {
  const finger = fingerOn(`account-row-${id}-swipe-track`);
  await finger.pull(-250, 0);
  await finger.letGo();
};

describe("Accounts", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("a swipe on a row offers its update and Edit; opening one row closes the last", async () => {
    const h = personaHousehold(HOMEOWNER);
    const { onUpdateBalance, onEditAccount, onOpenAccount } = await accounts(fakeApi(routes(h)));
    await screen.findByTestId("accounts-hero");
    const [current, mortgage] = [h.idOf("Current account"), h.idOf("Residential mortgage")];
    await swipe(current);
    expect(screen.getByRole("button", { name: "Update balance" })).toBeOnTheScreen();
    await swipe(mortgage);
    expect(screen.queryByRole("button", { name: "Update balance" })).toBeNull();
    await act(async () =>
      fireEvent.press(screen.getByRole("button", { name: "Update amount owed" })),
    );
    expect(onUpdateBalance.mock.calls).toEqual([[mortgage]]);
    await swipe(current);
    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Edit" })));
    expect(onEditAccount.mock.calls).toEqual([[current]]);
    expect(onOpenAccount).not.toHaveBeenCalled();
  });

  it("the home owner: the total, each group with its total, in web's order (acceptance 1)", async () => {
    await accounts(fakeApi(routes(personaHousehold(HOMEOWNER))));
    // Own 427,000 less owe 195,600.
    expect(await screen.findByLabelText("Net worth, £231,400")).toBeOnTheScreen();
    expect(rowsIn("accounts-own")).toEqual([
      "Current account, £3,400",
      "Easy access savings, Savings, £7,600",
      "Cash ISA, Savings, £10,000",
      "See your ISA allowance",
      "Workplace pension, Pension, £96,000",
      "Home, Property, £310,000",
    ]);
    expect(screen.getByTestId("accounts-own-total").props.accessibilityLabel).toBe(
      "Total you own, £427,000",
    );
    expect(rowsIn("accounts-owe")).toEqual([
      "Residential mortgage, Mortgage, £186,000",
      "Credit card, £1,200",
      "Car loan, Loan, £8,400",
    ]);
    expect(screen.getByTestId("accounts-owe-total").props.accessibilityLabel).toBe(
      "Total you owe, £195,600",
    );
    expect(screen.queryByTestId("accounts-not-counted")).toBeNull();
  });

  it("the first ISA links to the allowance on Savings, once, under its row", async () => {
    const h = household([
      { name: "Easy access savings", type: "Saving", balance: 8200 },
      { name: "Child's ISA", type: "Saving", balance: 50, childMoney: true },
      { name: "Cash ISA", type: "Saving", balance: 100 },
      { name: "Second ISA", type: "Saving", balance: 200 },
    ]);
    const { onOpenSavings, onOpenAccount } = await accounts(fakeApi(routes(h)));
    await screen.findByTestId("accounts-hero");
    expect(rowsIn("accounts-own")).toEqual([
      "Easy access savings, Savings, £8,200",
      "Cash ISA, Savings, £100",
      "See your ISA allowance",
      "Second ISA, Savings, £200",
    ]);
    expect(screen.getAllByText("See your ISA allowance")).toHaveLength(1);
    await userEvent
      .setup({ advanceTimers: jest.advanceTimersByTime })
      .press(screen.getByRole("link", { name: "See your ISA allowance" }));
    expect(onOpenSavings).toHaveBeenCalledTimes(1);
    expect(onOpenAccount).not.toHaveBeenCalled();
  });

  it("draws Home's trend bars in the hero (the component's own tests cover a tap)", async () => {
    await accounts(fakeApi(routes(personaHousehold(HOMEOWNER))));
    const hero = await screen.findByTestId("accounts-hero");
    expect(within(hero).getByTestId("accounts-net-worth-trend")).toBeOnTheScreen();
  });

  it("explains net worth and each group's total with its working (W5)", async () => {
    await accounts(fakeApi(routes(personaHousehold(HOMEOWNER))));
    await screen.findByLabelText("Net worth, £231,400");
    expect(
      screen
        .getAllByRole("button")
        .map((b) => stringProp(b, "accessibilityLabel"))
        .filter((l: string | undefined) => l?.endsWith("worked out")),
    ).toEqual([
      "How net worth is worked out",
      "How total you own is worked out",
      "How total you owe is worked out",
    ]);
    await userEvent
      .setup({ advanceTimers: jest.advanceTimersByTime })
      .press(screen.getByRole("button", { name: "How net worth is worked out" }));
    // By hand: 427,000 owned - 195,600 owed = 231,400, the figure on the hero.
    expect(screen.getByTestId("accounts-hero-working-body")).toHaveTextContent(
      /^How this is worked outWhat you own£427,000−What you owe£195,600=Net worth£231,400(?![\d.,])/,
    );
  });

  it("opens as the prototype: web's line and Add account, then the hero; each group and row has its stamp tile", async () => {
    const props = await accounts(fakeApi(routes(personaHousehold(HOMEOWNER))));
    await screen.findByTestId("accounts-hero");
    expect(screen.getByText("See everything you own and owe in one place.")).toBeOnTheScreen();
    const ids: Array<string> = [];
    const walk = (node: unknown) => {
      if (!node || typeof node !== "object") {
        return;
      }
      const n = node as { props?: { testID?: string }; children?: Array<unknown> };
      if (n.props?.testID) {
        ids.push(n.props.testID);
      }
      for (const child of n.children ?? []) {
        walk(child);
      }
    };
    const json = screen.toJSON();
    for (const root of Array.isArray(json) ? json : [json]) {
      walk(root);
    }
    const order = ["accounts-intro", "accounts-hero", "accounts-own"];
    expect(ids.filter((id) => order.includes(id))).toEqual(order);
    // No add button on the page (build spec, 10 Dec 2026): "Add account" is the page's own action
    // in the quick actions plus menu, and says it repeats the "Add an account" quick action.
    expect(screen.queryByTestId("accounts-add-account")).toBeNull();
    expect(screen.queryByRole("button", { name: "Add account" })).toBeNull();
    expect(props.probe.actions().map(({ id, label, sameAs }) => [id, label, sameAs])).toEqual([
      ["add-account", "Add account", "addAccount"],
    ]);
    await props.probe.press("Add account");
    expect(props.onAddAccount).toHaveBeenCalledTimes(1);
    const hidden = { includeHiddenElements: true };
    expect(screen.getByTestId("accounts-own-header-tile", hidden)).toBeTruthy();
    expect(screen.getByTestId("accounts-owe-header-tile", hidden)).toBeTruthy();
    // Every row (eight here) leads with its type's tile; the tiles are not read.
    const rows = screen
      .getAllByTestId(/^account-row-/)
      .filter(
        (r) => !String(r.props.testID).endsWith("-tile") && r.props.accessibilityRole === "link",
      );
    expect(rows).toHaveLength(8);
    for (const r of rows) {
      expect(screen.getByTestId(`${r.props.testID}-tile`, hidden)).toBeTruthy();
      expect(screen.queryByTestId(`${r.props.testID}-tile`)).toBeNull();
      // Web's Accounts rows carry no chevron (device check, M1 step 5).
      expect(screen.queryByTestId(`${r.props.testID}-chevron`, hidden)).toBeNull();
    }
    // Web's netWorthAfter: the basis line and the history link share one wrapping row, both in
    // the inline link style, then the check-in, 8 points under them.
    const links = screen.getByTestId("accounts-links");
    expect(StyleSheet.flatten(links.props.style)).toMatchObject({
      flexDirection: "row",
      flexWrap: "wrap",
      columnGap: 16,
    });
    expect(within(links).getByTestId("accounts-basis-line")).toBeTruthy();
    expect(within(links).getByTestId("accounts-view-history")).toBeTruthy();
    expect(
      StyleSheet.flatten(screen.getByText("See how it has changed").props.style),
    ).toMatchObject({ fontSize: 14, fontWeight: "400", textDecorationLine: "underline" });
    expect(StyleSheet.flatten(screen.getByTestId("accounts-after-hero").props.style)).toMatchObject(
      { gap: 8 },
    );
  });

  it("with no accounts: web's line over the empty state, whose button is the one way to add", async () => {
    await accounts(fakeApi(routes(household([]))));
    expect(await screen.findByTestId("accounts-empty")).toBeOnTheScreen();
    expect(screen.getByText("See everything you own and owe in one place.")).toBeOnTheScreen();
    expect(screen.getAllByTestId("accounts-add-account")).toHaveLength(1);
    expect(screen.queryByTestId("accounts-intro")).toBeNull();
    // Web's empty Accounts picture above the words (A11), hidden from screen readers.
    const picture = screen.getByTestId("accounts-empty-illustration", {
      includeHiddenElements: true,
    });
    expect(picture.props.accessibilityElementsHidden).toBe(true);
    // empty-accounts is 300 by 286 grid units (empty-debt is 304 high).
    expect(
      StyleSheet.flatten(
        screen.getByTestId("accounts-empty-picture", { includeHiddenElements: true }).props.style,
      ),
    ).toMatchObject({ aspectRatio: 300 / 286 });
  });

  it("the renter: one debt has no total; the student loan sits under not counted, with its facts", async () => {
    await accounts(fakeApi(routes(personaHousehold(RENTER))));
    // 13,500 owned less 1,800 owed.
    expect(await screen.findByLabelText("Net worth, £11,700")).toBeOnTheScreen();
    expect(rowsIn("accounts-owe")).toEqual(["Credit card, £1,800"]);
    expect(screen.queryByTestId("accounts-owe-total")).toBeNull();
    expect(rowsIn("accounts-not-counted")).toEqual(["Student loan, £38,500"]);
    expect(
      screen.getByText(
        "Repayments come out of your pay as you earn, and any balance left at the end of the repayment term is written off.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText("Not counting your student loan.")).toBeOnTheScreen();
  });

  const FAMILY = household([
    { name: "Current account", type: "Current", balance: 1000 },
    { name: "Easy access savings", type: "Saving", balance: 5000 },
    { name: "For Sam", type: "Saving", balance: 2000, childMoney: true },
    { name: "Sam's fund", type: "Investment", balance: 3000, childMoney: true },
  ]);

  it("lists a child's money apart, with its own total and out of the page's figure", async () => {
    await accounts(fakeApi(routes(FAMILY)));
    // 1,000 + 5,000, without the child's 2,000 + 3,000.
    expect(await screen.findByLabelText("Net worth, £6,000")).toBeOnTheScreen();
    expect(rowsIn("accounts-own")).toHaveLength(2);
    expect(rowsIn("accounts-children").map((r) => String(r).split(",")[0])).toEqual([
      "For Sam",
      "Sam's fund",
    ]);
    expect(screen.getByLabelText("Total children's savings, £5,000")).toBeOnTheScreen();
    expect(screen.queryByTestId("accounts-not-counted")).toBeNull();
    expect(screen.getByText("Not counting your children's savings.")).toBeOnTheScreen();
  });

  it("with Hide amounts on, a child's money is still listed once, in its own group", async () => {
    const { ui } = withApi(
      <HideAmountsChoiceContext.Provider value={{ on: true, setOn: jest.fn() }}>
        <Accounts
          onSignOut={jest.fn()}
          onOpenAccount={jest.fn()}
          onUpdateBalance={jest.fn()}
          onEditAccount={jest.fn()}
          onAddAccount={jest.fn()}
          onAddEstimate={jest.fn()}
          onOpenHistory={jest.fn()}
          onOpenCheckIn={jest.fn()}
          onChangeWhatCounts={jest.fn()}
          onOpenSavings={jest.fn()}
          marketingOrigin="https://m.test.invalid"
          notice={null}
          now={NOW}
        />
      </HideAmountsChoiceContext.Provider>,
      fakeApi(routes(FAMILY)).client,
    );
    await render(ui);
    await screen.findByTestId("accounts-children");
    expect(rowsIn("accounts-own")).toHaveLength(2);
    expect(rowsIn("accounts-children")).toHaveLength(2);
  });

  it("nothing left out but a choice applies: Change what counts on its own, opening the app's setting (S9)", async () => {
    const { onChangeWhatCounts } = await accounts(fakeApi(routes(personaHousehold(HOMEOWNER))));
    await userEvent.setup().press(await screen.findByRole("link", { name: "Change what counts" }));
    expect(onChangeWhatCounts).toHaveBeenCalledTimes(1);
    expect(Linking.openURL).not.toHaveBeenCalled();
    expect(screen.queryByText(/Not counting/)).toBeNull();
  });

  it("a joint mortgage reads Joint, 50% at half the balance; an overdrawn account is owed (acceptance 6, 7)", async () => {
    await accounts(
      fakeApi(
        routes(
          household([
            {
              name: "Residential mortgage",
              type: "Mortgage",
              balance: -186_000,
              ownership: "joint",
              sharePercent: 50,
            },
            {
              name: "Home",
              type: "Property",
              balance: 310_000,
              ownership: "joint",
              sharePercent: 50,
            },
            { name: "Current account", type: "Current", balance: -350 },
          ]),
        ),
      ),
    );
    // Half of 186,000 is 93,000; the overdrawn 350 is owed.
    expect(await screen.findByTestId("accounts-owe")).toBeOnTheScreen();
    expect(rowsIn("accounts-owe")).toEqual([
      "Current account, £350",
      "Residential mortgage, Mortgage, Joint, 50%, £93,000",
    ]);
    expect(rowsIn("accounts-own")).toEqual(["Home, Property, Joint, 50%, £155,000"]);
    // One row: a total would repeat it.
    expect(screen.queryByTestId("accounts-own-total")).toBeNull();
    // Owe 93,000 + 350 = 93,350; own 155,000; the total 155,000 - 93,350 = 61,650.
    expect(screen.getByTestId("accounts-owe-total").props.accessibilityLabel).toBe(
      "Total you owe, £93,350",
    );
    expect(screen.getByLabelText("Net worth, £61,650")).toBeOnTheScreen();
    expect(screen.queryByText("-£350")).toBeNull();
  });

  it("a row opens its account; the links open history, the check-in and the add form (S8)", async () => {
    const h = household();
    const props = await accounts(fakeApi(routes(h)));
    const user = userEvent.setup();
    await user.press(await screen.findByRole("link", { name: "Mortgage, £185,000" }));
    expect(props.onOpenAccount).toHaveBeenCalledWith(h.idOf("Mortgage"));
    await user.press(screen.getByRole("link", { name: "See how it has changed" }));
    expect(props.onOpenHistory).toHaveBeenCalledTimes(1);
    await user.press(screen.getByRole("button", { name: "Start monthly check-in" }));
    expect(props.onOpenCheckIn).toHaveBeenCalledTimes(1);
    // "Add account" is in the quick actions plus menu ("On this page").
    await props.probe.press("Add account");
    expect(props.onAddAccount).toHaveBeenCalledTimes(1);
    // A mortgage with no home listed: the line asks for an estimate, added in the app.
    expect(
      screen.getByText("A mortgaged property is not counted until you add its value."),
    ).toBeOnTheScreen();
    await user.press(screen.getByRole("link", { name: "Add an estimate" }));
    expect(props.onAddEstimate).toHaveBeenCalledTimes(1);
    expect(props.onAddAccount).toHaveBeenCalledTimes(1);
    expect(Linking.openURL).not.toHaveBeenCalled();
  });

  it("offers no check-in while that area is closed to the person", async () => {
    await accounts(
      fakeApi({
        ...routes(household()),
        "GET /features": () => ({ features: ["accountsList", "netWorthHistory"] }),
      }),
    );
    await screen.findByTestId("accounts-view-history");
    await waitFor(() => expect(screen.queryByTestId("accounts-open-check-in")).toBeNull());
  });

  it("a save that left something out says so once, at the top", async () => {
    await accounts(fakeApi(routes(household())), "We saved the property.");
    expect(await screen.findByText("We saved the property.")).toBeOnTheScreen();
    await accounts(fakeApi(routes(household())));
    await screen.findByTestId("accounts-hero");
    expect(screen.queryByText("We saved the property.")).toBeNull();
  });

  it("no accounts: No accounts yet with web's sentence and the add button, never £0", async () => {
    await accounts(fakeApi(routes(household([]))));
    expect(await screen.findByRole("header", { name: "No accounts yet" })).toBeOnTheScreen();
    expect(
      screen.getByText(
        "Add a current account, savings or pension and your totals will appear here.",
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByText("£0")).toBeNull();
    expect(screen.queryByTestId("accounts-own")).toBeNull();
    const props = await accounts(fakeApi(routes(household([]))));
    await userEvent.setup().press(await screen.findByRole("button", { name: "Add account" }));
    expect(props.onAddAccount).toHaveBeenCalledTimes(1);
    expect(Linking.openURL).not.toHaveBeenCalled();
  });

  it("loading: nothing for 200 ms, then blocks that stay 400 ms, then the list", async () => {
    let answer: (value: unknown) => void = () => {};
    const h = household();
    await accounts(
      fakeApi(
        routes(h, {
          "GET /accounts": () =>
            new Promise((resolve) => {
              answer = resolve;
            }),
        }),
      ),
    );
    await act(async () => jest.advanceTimersByTimeAsync(199));
    expect(screen.queryByTestId("accounts-loading")).toBeNull();
    await act(async () => jest.advanceTimersByTimeAsync(1));
    expect(screen.getByLabelText("Loading your accounts")).toBeOnTheScreen();
    await act(async () => {
      answer(h.accounts);
      await jest.advanceTimersByTimeAsync(50);
    });
    expect(screen.getByTestId("accounts-loading")).toBeOnTheScreen();
    await act(async () => jest.advanceTimersByTimeAsync(349));
    expect(screen.getByTestId("accounts-loading")).toBeOnTheScreen();
    await act(async () => jest.advanceTimersByTimeAsync(1));
    expect(screen.queryByTestId("accounts-loading")).toBeNull();
    expect(screen.getByTestId("accounts-hero")).toBeOnTheScreen();
  });

  it("unavailable after the retries: could not load with Try again, never No accounts yet or £0", async () => {
    let down = true;
    const h = household();
    const api = fakeApi(
      routes(h, { "GET /accounts": () => (down ? fail("unavailable", 503) : h.accounts) }),
    );
    await accounts(api);
    await act(async () => jest.advanceTimersByTimeAsync(10_000));
    expect(screen.getByText("We could not load your accounts")).toBeOnTheScreen();
    expect(screen.getByText("Check your connection and try again.")).toBeOnTheScreen();
    expect(screen.queryByText("No accounts yet")).toBeNull();
    expect(screen.queryByText("£0")).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
    down = false;
    await userEvent.setup().press(screen.getByTestId("accounts-retry"));
    await settle();
    expect(screen.getByTestId("accounts-hero")).toBeOnTheScreen();
  });

  it("out of step: the out-of-step words, never the connection (acceptance 12)", async () => {
    const h = household();
    const { balance: _left, ...noBalance } = h.accounts[0] as (typeof h.accounts)[number];
    await accounts(
      fakeApi(routes(h, { "GET /accounts": () => [noBalance, ...h.accounts.slice(1)] })),
    );
    expect(
      await screen.findByText(
        "This version of the app did not understand Flump's answer. Try again later, or update the app if an update is available.",
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/connection/)).toBeNull();
    expect(screen.queryByText("No accounts yet")).toBeNull();
    expect(screen.getByTestId("accounts-retry")).toBeOnTheScreen();
  });

  it("an older backend (fields missing) and a newer one (fields added) still show the list", async () => {
    const h = household([
      {
        name: "Mortgage",
        type: "Mortgage",
        balance: -200_000,
        ownership: "joint",
        sharePercent: 50,
      },
      { name: "Current account", type: "Current", balance: 1000, oct: 900 },
    ]);
    // No name, subtype, share or ownership on the first; a later backend's field on the second.
    const older = h.accounts.map(({ name: _n, accountSubtype: _s, sharePercent: _p, ...a }, i) =>
      i === 0 ? { ...a, ownership: undefined } : { ...a, name: "Current account", later: 1 },
    );
    const details = h.details.map(({ source: _s, ...d }) => ({ ...d, laterField: "new" }));
    await accounts(
      fakeApi(routes(h, { "GET /accounts": () => older, "GET /account-details": () => details })),
    );
    // With no ownership the mortgage counts whole: 1,000 - 200,000.
    expect(await screen.findByLabelText("Net worth, minus £199,000")).toBeOnTheScreen();
    expect(rowsIn("accounts-owe")).toEqual(["Mortgage, £200,000"]);
  });

  it("terms not agreed: the terms screen, with Sign out", async () => {
    const props = await accounts(
      fakeApi({
        ...routes(household()),
        "GET /accounts": () => fail("forbidden", 403, "terms_not_accepted"),
      }),
    );
    expect(
      await screen.findByRole("header", {
        name: "Please check our terms and privacy notice",
      }),
    ).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByRole("button", { name: "Sign out" }));
    expect(props.onSignOut).toHaveBeenCalledTimes(1);
  });

  it("no profile yet: the way to set up, not an empty list", async () => {
    await accounts(fakeApi({ ...routes(household()), "GET /user-profile": () => undefined }));
    expect(
      await screen.findByRole("header", { name: "Finish setting up Flump" }),
    ).toBeOnTheScreen();
    expect(screen.queryByText("No accounts yet")).toBeNull();
  });

  it("pull to refresh reads again and keeps the list; a failed refresh keeps it too", async () => {
    let down = false;
    const h = household();
    const api = fakeApi(
      routes(h, { "GET /accounts": () => (down ? fail("unavailable", 503) : h.accounts) }),
    );
    await accounts(api);
    expect(await screen.findByTestId("accounts-hero")).toBeOnTheScreen();
    await settle();
    down = true;
    await act(async () => {
      void refreshControl()?.onRefresh();
    });
    expect(api.calls.filter((c) => c.path === "/accounts").length).toBeGreaterThanOrEqual(2);
    await act(async () => jest.advanceTimersByTimeAsync(10_000));
    expect(refreshControl()?.refreshing).toBe(false);
    expect(screen.getByTestId("accounts-hero")).toBeOnTheScreen();
    expect(screen.queryByTestId("accounts-error")).toBeNull();
  });
});

describe("Accounts: a balance below zero to check (ruled 27 November 2026)", () => {
  it("an overdrawn savings account is owed with web's note; an overdrawn current account has none", async () => {
    jest.useFakeTimers();
    const h = household([
      { name: "Everyday", type: "Current", balance: -200, nov: -200 },
      { name: "Rainy day", type: "Saving", balance: -150, nov: -150 },
    ]);
    await accounts(fakeApi(routes(h)));
    await act(async () => jest.advanceTimersByTimeAsync(0));
    const note = "This balance is below zero. Check the amount or the account type.";
    expect(screen.getByTestId(`account-row-${h.idOf("Rainy day")}-note`)).toHaveTextContent(note);
    expect(screen.getByTestId(`account-row-${h.idOf("Rainy day")}`).props.accessibilityLabel).toBe(
      `Rainy day, Savings, £150, ${note}`,
    );
    expect(screen.queryByTestId(`account-row-${h.idOf("Everyday")}-note`)).toBeNull();
    jest.useRealTimers();
  });

  it("with Hide amounts on, the note does not show and is not read (owner decision 9 Dec 2026)", async () => {
    jest.useFakeTimers();
    const h = household([{ name: "Rainy day", type: "Saving", balance: -150, nov: -150 }]);
    const { ui } = withApi(
      <HideAmountsChoiceContext.Provider value={{ on: true, setOn: jest.fn() }}>
        <Accounts
          onSignOut={jest.fn()}
          onOpenAccount={jest.fn()}
          onUpdateBalance={jest.fn()}
          onEditAccount={jest.fn()}
          onAddAccount={jest.fn()}
          onAddEstimate={jest.fn()}
          onOpenHistory={jest.fn()}
          onOpenCheckIn={jest.fn()}
          onChangeWhatCounts={jest.fn()}
          onOpenSavings={jest.fn()}
          marketingOrigin="https://m.test.invalid"
          now={NOW}
        />
      </HideAmountsChoiceContext.Provider>,
      fakeApi(routes(h)).client,
    );
    await render(ui);
    await act(async () => jest.advanceTimersByTimeAsync(0));
    const row = `account-row-${h.idOf("Rainy day")}`;
    expect(screen.queryByTestId(`${row}-note`, { includeHiddenElements: true })).toBeNull();
    expect(screen.queryByText(/below zero/, { includeHiddenElements: true })).toBeNull();
    expect(screen.getByTestId(row).props.accessibilityLabel).toBe("Rainy day, Savings, Hidden");
    jest.useRealTimers();
  });
});

/** The Hide amounts switch, flipped from a test as This phone's switch flips it. */
const hiddenSwitch = createRef<{ set: (next: boolean) => void }>();
function Switchable({ children }: { children: React.ReactNode }) {
  const [on, set] = useState(false);
  useImperativeHandle(hiddenSwitch, () => ({ set }), []);
  return (
    <HideAmountsChoiceContext.Provider value={{ on, setOn: set }}>
      {children}
    </HideAmountsChoiceContext.Provider>
  );
}
const SWITCHABLE_SEEDS = [
  { name: "Everyday", type: "Current", balance: 2000, nov: 2000 },
  { name: "Easy access savings", type: "Saving", balance: 8200, nov: 8200 },
  { name: "Rainy day", type: "Saving", balance: -150, nov: -150 },
  { name: "Credit card", type: "Credit Card", balance: -650, nov: -650 },
  { name: "Car loan", type: "Loan", balance: -8400, nov: -8400 },
] as const;
/** The rows of one group, by test id, in order. */
const rowIdsIn = (group: string) =>
  within(screen.getByTestId(group))
    .getAllByRole("link")
    .map((r) => stringProp(r, "testID"));
const switchHidden = (on: boolean) =>
  act(async () => {
    hiddenSwitch.current?.set(on);
    await jest.advanceTimersByTimeAsync(0);
  });
async function renderSwitchable() {
  jest.useFakeTimers();
  const h = household([...SWITCHABLE_SEEDS]);
  const { ui } = withApi(
    <Switchable>
      <Accounts
        onSignOut={jest.fn()}
        onOpenAccount={jest.fn()}
        onUpdateBalance={jest.fn()}
        onEditAccount={jest.fn()}
        onAddAccount={jest.fn()}
        onAddEstimate={jest.fn()}
        onOpenHistory={jest.fn()}
        onOpenCheckIn={jest.fn()}
        onChangeWhatCounts={jest.fn()}
        onOpenSavings={jest.fn()}
        marketingOrigin="https://m.test.invalid"
        now={NOW}
      />
    </Switchable>,
    fakeApi(routes(h)).client,
  );
  await render(ui);
  await act(async () => jest.advanceTimersByTimeAsync(0));
  return h;
}

describe("Accounts: Hide amounts groups by kind, so no sign is given away (S18 follow-up)", () => {
  afterEach(() => jest.useRealTimers());
  it("hidden, a below-zero savings account sits with savings; shown, under what you owe; totals masked when hidden", async () => {
    const h = await renderSwitchable();
    const row = (name: string) => `account-row-${h.idOf(name)}`;
    // Shown, the shared rule (DECISIONS, 27 Nov 2026): a savings balance below zero is owed.
    const shownOwn = [row("Everyday"), row("Easy access savings")];
    const shownOwe = [row("Rainy day"), row("Credit card"), row("Car loan")];
    // Hidden, by kind alone, so its group never says the balance is below zero.
    const hiddenOwn = [row("Everyday"), row("Easy access savings"), row("Rainy day")];
    const hiddenOwe = [row("Credit card"), row("Car loan")];
    expect(rowIdsIn("accounts-own")).toEqual(shownOwn);
    expect(rowIdsIn("accounts-owe")).toEqual(shownOwe);
    expect(screen.getByTestId("accounts-own-total").props.accessibilityLabel).toBe(
      "Total you own, £10,200",
    );
    expect(screen.getByTestId("accounts-owe-total").props.accessibilityLabel).toBe(
      "Total you owe, £9,200",
    );

    await switchHidden(true);
    expect(rowIdsIn("accounts-own")).toEqual(hiddenOwn);
    expect(rowIdsIn("accounts-owe")).toEqual(hiddenOwe);
    expect(screen.getByTestId("accounts-own-total").props.accessibilityLabel).toBe(
      "Total you own, Hidden",
    );
    expect(screen.getByTestId("accounts-owe-total").props.accessibilityLabel).toBe(
      "Total you owe, Hidden",
    );
    expect(screen.queryByText(/£[\d,]+/, { includeHiddenElements: true })).toBeNull();
    expect(screen.queryByText(/below zero/, { includeHiddenElements: true })).toBeNull();

    await switchHidden(false);
    expect(rowIdsIn("accounts-own")).toEqual(shownOwn);
    expect(rowIdsIn("accounts-owe")).toEqual(shownOwe);
  });

  it("switching keeps every row that stays in its group, and both totals, mounted", async () => {
    const h = await renderSwitchable();
    // Rainy day changes group, so it alone is drawn afresh; Credit card becomes first and stays.
    const tracked = [
      ...SWITCHABLE_SEEDS.flatMap((s) =>
        s.name === "Rainy day" ? [] : [`account-row-${h.idOf(s.name)}`],
      ),
      "accounts-own-total",
      "accounts-owe-total",
    ];
    const before = tracked.map((id) => screen.getByTestId(id));
    await switchHidden(true);
    for (const [i, id] of tracked.entries()) {
      expect(screen.getByTestId(id)).toBe(before[i]);
    }
    await switchHidden(false);
    for (const [i, id] of tracked.entries()) {
      expect(screen.getByTestId(id)).toBe(before[i]);
    }
  });
});

describe("Accounts with saved figures offline (E12 S7 with S8)", () => {
  it("offers no way to add: no Add account and no Add an estimate, the sentence kept", async () => {
    jest.useFakeTimers();
    const probe = pageActionsProbe();
    const { ui } = withApi(
      probe.wrap(
        <ShellContext.Provider value={OFFLINE_SHELL}>
          <Accounts
            onSignOut={jest.fn()}
            onOpenAccount={jest.fn()}
            onUpdateBalance={jest.fn()}
            onEditAccount={jest.fn()}
            onAddAccount={jest.fn()}
            onAddEstimate={jest.fn()}
            onOpenHistory={jest.fn()}
            onOpenCheckIn={jest.fn()}
            onChangeWhatCounts={jest.fn()}
            onOpenSavings={jest.fn()}
            marketingOrigin="https://m.test.invalid"
            now={NOW}
          />
        </ShellContext.Provider>,
      ),
      fakeApi(routes(household())).client,
    );
    await render(ui);
    await act(async () => jest.advanceTimersByTimeAsync(0));
    expect(await screen.findByTestId("accounts-hero")).toBeOnTheScreen();
    // Adding writes: no page action for the plus menu offline.
    expect(probe.actions()).toEqual([]);
    // A mortgage with no home listed: the sentence stays, with no link to add one.
    expect(
      screen.getByText("A mortgaged property is not counted until you add its value."),
    ).toBeOnTheScreen();
    expect(screen.queryByRole("link", { name: "Add an estimate" })).toBeNull();
    expect(screen.queryByTestId("accounts-add-account")).toBeNull();
    // Nor does a row swipe to its update and Edit, which write.
    expect(screen.queryByTestId(/^account-row-.*-swipe$/)).toBeNull();
    jest.useRealTimers();
  });

  describe("on a tablet (tablet plan, piece 3)", () => {
    // accounts() settles and the presses advance Jest's clock, so these run on fake timers.
    beforeEach(() => {
      jest.useFakeTimers();
    });
    afterEach(() => {
      jest.useRealTimers();
    });

    it("an open total working stays open as the tablet turns across 840", async () => {
      await accounts(fakeApi(routes(personaHousehold(HOMEOWNER))));
      await screen.findByLabelText("Net worth, £231,400");
      await userEvent.setup({ advanceTimers: jest.advanceTimersByTime }).press(ownTotalWorking());
      expect(ownTotalWorking().props.accessibilityState?.expanded).toBe(true);
      await layOutScreen("accounts", 840);
      expect(gridLines("accounts-groups")).toHaveLength(1);
      expect(ownTotalWorking().props.accessibilityState?.expanded).toBe(true);
      await layOutScreen("accounts", 839);
      expect(ownTotalWorking().props.accessibilityState?.expanded).toBe(true);
    });

    it("from 840 what you own and owe sit side by side, as web's groups; not counted keeps one column", async () => {
      await accounts(fakeApi(routes(personaHousehold(RENTER))));
      expect(await screen.findByTestId("accounts-not-counted")).toBeOnTheScreen();
      await layOutScreen("accounts", 839);
      expect(gridLines("accounts-groups")).toEqual([]);
      await layOutScreen("accounts", 840);
      const [first = [], second = []] = gridLines("accounts-groups");
      expect(gridLines("accounts-groups")).toHaveLength(2);
      expect(first).toHaveLength(2);
      expect(first[0]).toContainElement(screen.getByTestId("accounts-own"));
      expect(first[1]).toContainElement(screen.getByTestId("accounts-owe"));
      // A lone last group stays in its column (web's grid leaves it there): its row has one cell
      // that is not the whole row.
      expect(second[0]).toContainElement(screen.getByTestId("accounts-not-counted"));
      expect(second.map((cell) => stringProp(cell, "testID"))).toEqual([
        undefined,
        "accounts-groups-empty",
      ]);
    });
  });
});

describe("Accounts outside the UK", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("keeps a student loan with no word of UK repayment rules", async () => {
    const h = personaHousehold(RENTER);
    await accounts(
      fakeApi(routes(h, { "GET /user-profile": () => ({ ...h.profile, country: "IE" }) })),
    );
    await settle();
    expect(rowsIn("accounts-not-counted")).toEqual(["Student loan, £38,500"]);
    expect(screen.queryByText(/Repayments come out of your pay/)).toBeNull();
  });
});

describe("Accounts with one closed", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const OLD = { name: "Old saver", type: "Saving", balance: 0, oct: 700, nov: 0 } as const;

  it("lists it apart, out of the total, and opens its page", async () => {
    const h = household([
      { name: "Cash", type: "Saving", balance: 5320, oct: 5000 },
      { ...OLD, closedOn: "2026-11-02" },
    ]);
    const { onOpenAccount } = await accounts(fakeApi(routes(h)));
    await screen.findByTestId("accounts-hero");
    expect(rowsIn("accounts-own")).toHaveLength(1);
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    await user.press(screen.getByRole("button", { name: "Closed accounts" }));
    await user.press(screen.getByRole("link", { name: "Old saver, Closed on 2 Nov 2026" }));
    expect(onOpenAccount.mock.calls).toEqual([[h.idOf("Old saver")]]);
  });

  it("Reopen puts it back in the list and says its balance starts at £0", async () => {
    const h = household([
      { name: "Cash", type: "Saving", balance: 5320, oct: 5000 },
      { ...OLD, closedOn: "2026-11-02" },
    ]);
    const id = h.idOf("Old saver");
    let reopened = false;
    const api = fakeApi(
      routes(h, {
        "GET /accounts": () =>
          h.accounts.map((a) => (a.id === id && reopened ? { ...a, closedOn: null } : a)),
        [`PATCH /accounts/${id}`]: () => {
          reopened = true;
          return { id };
        },
      }),
    );
    const { onOpenAccount } = await accounts(api);
    await screen.findByTestId("accounts-hero");
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    await user.press(screen.getByRole("button", { name: "Closed accounts" }));
    await user.press(screen.getByRole("button", { name: "Reopen Old saver" }));
    await settle();
    expect(api.calls.filter((c) => c.method === "PATCH").map((c) => c.body)).toEqual([
      { closed: false },
    ]);
    expect(await screen.findByTestId("accounts-reopened")).toHaveTextContent(
      "Old saver reopened. Its balance is £0 until you update it.",
    );
    expect(rowsIn("accounts-own")).toHaveLength(2);
    expect(screen.queryByTestId("accounts-closed")).toBeNull();
    expect(onOpenAccount).not.toHaveBeenCalled();
  });

  it("offline, the closed ones are listed and none can be reopened", async () => {
    const h = household([
      { name: "Cash", type: "Saving", balance: 5320, oct: 5000 },
      { ...OLD, closedOn: "2026-11-02" },
    ]);
    await accounts(fakeApi(routes(h)), null, true);
    await screen.findByTestId("accounts-hero");
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    await user.press(screen.getByRole("button", { name: "Closed accounts" }));
    expect(screen.getByRole("link", { name: /^Old saver/ })).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: /^Reopen/ })).toBeNull();
  });

  it("with only closed ones, the empty page still leads to them", async () => {
    const h = household([{ ...OLD, closedOn: "2026-11-02" }]);
    const { onOpenHistory } = await accounts(fakeApi(routes(h)));
    expect(await screen.findByTestId("accounts-empty")).toBeOnTheScreen();
    expect(screen.getByText("No open accounts")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Closed accounts" })).toBeOnTheScreen();
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    await user.press(screen.getByRole("link", { name: "See how it has changed" }));
    expect(onOpenHistory).toHaveBeenCalledTimes(1);
  });
});

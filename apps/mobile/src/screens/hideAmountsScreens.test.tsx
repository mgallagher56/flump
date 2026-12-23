import { HIDE_AMOUNTS } from "@flump/copy/settings";
import { act, render, screen } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { Linking } from "react-native";
import { Text } from "../components/Text/Text";
import { fakeApi, withApi } from "../data/fakeApi";
import { HOMEOWNER, personaHousehold } from "../features/accounts/accountsTestData";
import { household, NOW, routes } from "../features/check-in/checkInTestData";
import type { BudgetSeed } from "../features/check-in/checkInTestData";
import { numberProp } from "../testing/hostTree";
import { HideAmountsChoiceContext } from "../theme/hideAmounts";
import { AccountDetail } from "./AccountDetail/AccountDetail";
import { Accounts } from "./Accounts/Accounts";
import { Home } from "./Home/Home";

/**
 * E12 S18 ruling 1: with Hide amounts on, Home and the Accounts list draw one fixed mask in place
 * of every amount, read as "Hidden"; no digit of an amount reaches the text or what a screen reader
 * hears. Every other page stays readable.
 */

/** Today 2026-11 (NOW): recorded in September, October and November, so the bars and a change show. */
const SEEDS = [
  { name: "Current account", type: "Current", balance: 2100, sep: 1800, oct: 1900, nov: 2100 },
  {
    name: "Easy access savings",
    type: "Saving",
    balance: 50_000,
    sep: 49_000,
    oct: 49_880,
    nov: 50_000,
  },
  { name: "Credit card", type: "Credit Card", balance: -1800, sep: -1800, oct: -1835, nov: -1800 },
] as const;
const BUDGET: ReadonlyArray<BudgetSeed> = [
  { name: "Salary after tax", category: "income", amount: 2085, isIncome: true },
  { name: "Rent", category: "housing", amount: 950, isEssential: true },
];

/** Every figure the Home and Accounts screens above draw, as text and as spoken. */
const HOME_FIGURES = ["50,300", "355", "1,135", "1,800", "49,945", "49,000"];
const ACCOUNTS_FIGURES = ["231,400", "427,000", "195,600", "186,000", "310,000", "3,400"];

const choice = (on: boolean) => ({ on, setOn: jest.fn() });

const settle = () => act(async () => jest.advanceTimersByTimeAsync(0));

/** The props that carry what a screen reader hears. */
interface SpokenProps {
  accessibilityLabel?: unknown;
  accessibilityHint?: unknown;
  "aria-label"?: unknown;
  accessibilityValue?: { text?: unknown };
}

/** Every string drawn or read out: text, labels, hints and values, hidden elements included. */
function everyString(): Array<string> {
  const found: Array<string> = [];
  const walk = (node: unknown) => {
    if (typeof node === "string") {
      found.push(node);
      return;
    }
    if (!node || typeof node !== "object") {
      return;
    }
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    const { props, children } = node as { props?: SpokenProps; children?: unknown };
    for (const value of [
      props?.accessibilityLabel,
      props?.accessibilityHint,
      props?.["aria-label"],
      props?.accessibilityValue?.text,
    ]) {
      if (typeof value === "string") {
        found.push(value);
      }
    }
    walk(children);
  };
  walk(screen.toJSON());
  return found;
}

/** Strings that carry an amount: a pound sign before a digit, or one of the known figures. */
function amountsIn(strings: ReadonlyArray<string>, figures: ReadonlyArray<string>) {
  return strings.filter(
    (s) => /£\s*[-+]?\d/.test(s) || figures.some((figure) => s.includes(figure)),
  );
}

async function renderIn(on: boolean, ui: ReactElement, api: ReturnType<typeof fakeApi>) {
  const wrapped = withApi(
    <HideAmountsChoiceContext.Provider value={choice(on)}>{ui}</HideAmountsChoiceContext.Provider>,
    api.client,
  );
  await render(wrapped.ui);
}

const homeUi = (
  <Home
    onSignOut={jest.fn()}
    onOpenCheckIn={jest.fn()}
    onOpenImports={jest.fn()}
    onOpenHistory={jest.fn()}
    onOpenAccounts={jest.fn()}
    onOpenConnectAi={jest.fn()}
    onAddAccount={jest.fn()}
    onAddEstimate={jest.fn()}
    onAddBudget={jest.fn()}
    onOpenCard={jest.fn()}
    onOpenSetupStep={jest.fn()}
    onFinishSetup={jest.fn()}
    marketingOrigin="https://m.test.invalid"
    now={NOW}
  />
);

const accountsUi = (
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
);

const HOME_HOUSEHOLD = household(
  SEEDS,
  { latestCompletedMonth: "2026-10", latestStartedMonth: "2026-10" },
  BUDGET,
);
const homeApi = () =>
  fakeApi(
    routes(HOME_HOUSEHOLD, {
      "GET /user-profile": () => ({ ...HOME_HOUSEHOLD.profile, dashboardWidgets: undefined }),
    }),
  );

beforeAll(async () => {
  await renderIn(false, homeUi, homeApi());
  await screen.findByTestId("home-hero");
  await screen.unmount();
}, 30_000);

describe("hide amounts on Home and the Accounts list (E12 S18)", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("off: Home draws its figures (the known figures are really there)", async () => {
    await renderIn(false, homeUi, homeApi());
    await screen.findByTestId("home-hero");
    await screen.findByTestId("home-sections");
    await settle();
    expect(amountsIn(everyString(), HOME_FIGURES).length).toBeGreaterThan(5);
    expect(screen.getByTestId("home-hero-change")).toBeOnTheScreen();
    expect(everyString().some((s) => s.includes("Spending each month, £"))).toBe(true);
  });

  it("on: Home shows no amount anywhere, reads Hidden, and draws no change line", async () => {
    await renderIn(true, homeUi, homeApi());
    await screen.findByTestId("home-hero");
    await screen.findByTestId("home-sections");
    await settle();
    expect(amountsIn(everyString(), HOME_FIGURES)).toEqual([]);
    expect(screen.getAllByText(HIDE_AMOUNTS.mask).length).toBeGreaterThanOrEqual(3);
    expect(screen.getByLabelText("Net worth, Hidden")).toBeOnTheScreen();
    expect(screen.queryByTestId("home-hero-change")).toBeNull();
    expect(screen.queryByTestId("home-hero-working")).toBeNull();
    expect(screen.getByLabelText("Spending each month, Hidden")).toBeOnTheScreen();
  });

  it("on: the trend bars draw level and their summary says Hidden", async () => {
    await renderIn(true, homeUi, homeApi());
    const bars = await screen.findByTestId("net-worth-trend");
    expect(bars.props.accessibilityLabel).toBe(HIDE_AMOUNTS.spoken);
    const heights = ["2026-09", "2026-10", "2026-11"].map((month) =>
      numberProp(
        screen.getByTestId(`net-worth-trend-bar-${month}`, { includeHiddenElements: true }),
        "height",
      ),
    );
    expect(heights[0]).toBeGreaterThan(0);
    expect(new Set(heights).size).toBe(1);
  });

  it("off: the Accounts list draws its figures", async () => {
    await renderIn(false, accountsUi, fakeApi(routes(personaHousehold(HOMEOWNER))));
    await screen.findByTestId("accounts-hero");
    await settle();
    expect(amountsIn(everyString(), ACCOUNTS_FIGURES).length).toBeGreaterThan(5);
    // The working is offered when amounts show, so its absence while hidden is meaningful.
    expect(screen.getByTestId("accounts-own-total-working-trigger")).toBeOnTheScreen();
  });

  it("on: the Accounts list shows no amount anywhere and reads Hidden", async () => {
    await renderIn(true, accountsUi, fakeApi(routes(personaHousehold(HOMEOWNER))));
    await screen.findByTestId("accounts-hero");
    await settle();
    expect(amountsIn(everyString(), ACCOUNTS_FIGURES)).toEqual([]);
    expect(screen.getByLabelText("Net worth, Hidden")).toBeOnTheScreen();
    expect(screen.getByLabelText("Residential mortgage, Mortgage, Hidden")).toBeOnTheScreen();
    expect(screen.getByTestId("accounts-own-total").props.accessibilityLabel).toBe(
      "Total you own, Hidden",
    );
    // The total stays mounted so focus holds when Hide amounts is switched, but offers no working.
    expect(screen.queryByTestId("accounts-own-total-working-trigger")).toBeNull();
    expect(screen.queryByTestId("accounts-own-total-working-body")).toBeNull();
    // The same mask for every figure, whatever its size.
    const masks = screen.getAllByText(HIDE_AMOUNTS.mask);
    expect(masks.length).toBeGreaterThanOrEqual(10);
  });

  it("on: another page (an account's own page) still shows its figures", async () => {
    const h = personaHousehold(HOMEOWNER);
    await renderIn(
      true,
      <AccountDetail
        id={h.idOf("Residential mortgage")}
        onSignOut={jest.fn()}
        onBackToAccounts={jest.fn()}
        onEdit={jest.fn()}
        onOpenOwnerPage={jest.fn()}
        marketingOrigin="https://m.test.invalid"
        header={(title) => <Text>{title}</Text>}
        now={NOW}
      />,
      fakeApi(routes(h)),
    );
    expect(await screen.findByLabelText("Amount owed, £186,000, As of October")).toBeOnTheScreen();
    expect(screen.queryByText(HIDE_AMOUNTS.mask)).toBeNull();
  });
});

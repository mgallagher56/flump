import { render, screen, userEvent, waitFor } from "@testing-library/react-native";
import { fail, fakeApi, withApi } from "../../data/fakeApi";
import { HOMEOWNER, personaHousehold } from "../../features/accounts/accountsTestData";
import { household, NOW, routes } from "../../features/check-in/checkInTestData";
import type { Household } from "../../features/check-in/checkInTestData";
import { stringProp } from "../../testing/hostTree";
import { YourYear } from "./YourYear";

/** The home owner with May to August recorded in 2025, and September and October in 2026. */
function twoYears(): Household {
  const h = personaHousehold(HOMEOWNER);
  return { ...h, details: h.details.map((d) => (d.month <= 8 ? { ...d, year: 2025 } : d)) };
}

/** The same, with May recorded in 2024 too: three years, enough for bars. */
function threeYears(): Household {
  const h = twoYears();
  const early = h.details.filter((d) => d.year === 2025 && d.month === 5);
  return {
    ...h,
    details: [...h.details, ...early.map((d) => ({ ...d, id: d.id + 1000, year: 2024 }))],
  };
}

async function open(h: Household, overrides = {}, offline = false) {
  const api = fakeApi(routes(h, overrides));
  const { ui } = withApi(
    <YourYear
      offline={offline}
      onSignOut={jest.fn()}
      marketingOrigin="https://m.test.invalid"
      now={NOW}
    />,
    api.client,
  );
  await render(ui);
  return api;
}

// The first render loads React Native's components and the engine: its own time, as in
// NetWorthHistory.test.tsx.
beforeAll(async () => {
  await open(twoYears());
  await screen.findByTestId("your-year-hero");
  await screen.unmount();
}, 30_000);

describe("YourYear", () => {
  it("gives two years in words and in the list, and draws them from three", async () => {
    await open(twoYears());
    expect(await screen.findByTestId("your-year-bars-summary")).toHaveTextContent(
      /last month recorded each year, 2025 to 2026/,
    );
    expect(screen.getByTestId("your-year-few-years")).toBeOnTheScreen();
    expect(screen.queryByTestId("your-year-bars")).toBeNull();
    await screen.unmount();
    await open(threeYears());
    expect(await screen.findByTestId("your-year-bars")).toBeOnTheScreen();
    expect(screen.queryByTestId("your-year-few-years")).toBeNull();
  });

  it("says which account's balance is carried from an earlier month", async () => {
    const h = twoYears();
    const [first] = h.accounts;
    h.details = h.details.filter(
      (d) => !(d.accountId === first?.id && d.year === 2025 && d.month === 8),
    );
    await open(h);
    const user = userEvent.setup();
    await user.press(await screen.findByTestId("your-year-select"));
    await user.press(await screen.findByTestId("your-year-select-option-2025"));
    await user.press(screen.getByTestId("your-year-accounts-toggle"));
    expect(screen.getAllByText(/August 2025: carried forward/)).toHaveLength(1);
  });

  it("says a past year's balance was added later for an account they already had", async () => {
    const h = twoYears();
    const [first] = h.accounts;
    h.accounts = h.accounts.map((a) => (a === first ? { ...a, heldBefore: true } : a));
    h.details = h.details.filter((d) => !(d.accountId === first?.id && d.year === 2025));
    await open(h);
    const user = userEvent.setup();
    await user.press(await screen.findByTestId("your-year-select"));
    await user.press(await screen.findByTestId("your-year-select-option-2025"));
    await user.press(screen.getByTestId("your-year-accounts-toggle"));
    expect(screen.getAllByText(/August 2025: added later/)).toHaveLength(1);
    expect(screen.queryByText(/August 2025: carried forward/)).toBeNull();
  });

  it("still counts an account closed since in the months before it closed", async () => {
    const h = twoYears();
    const mortgage = h.accounts.find((a) => a.name === "Residential mortgage");
    h.accounts = h.accounts.map((a) =>
      a === mortgage ? { ...a, balance: 0, closedOn: "2026-10-20" } : a,
    );
    h.details = h.details.map((d) =>
      d.accountId === mortgage?.id && d.year === 2026 && d.month === 10 ? { ...d, value: 0 } : d,
    );
    await open(h);
    const user = userEvent.setup();
    await user.press(await screen.findByTestId("your-year-select"));
    await user.press(await screen.findByTestId("your-year-select-option-2025"));
    // As with the mortgage open: three steps of £2,575.
    expect(
      await screen.findByLabelText("Net worth change in 2025, plus £7,725, May to August 2025."),
    ).toBeOnTheScreen();
    await user.press(screen.getByTestId("your-year-accounts-toggle"));
    expect(screen.getByLabelText(/^Residential mortgage \(owed\)/)).toHaveTextContent(/£187,650/);
  });

  it("opens on this year so far, changed since the last month recorded before it", async () => {
    await open(twoYears());
    // Two steps of £2,575 from August 2025's 223,675 to October 2026's 228,825.
    expect(
      await screen.findByLabelText(
        "Net worth change in 2026 so far, plus £5,150, August 2025 to October 2026.",
      ),
    ).toBeOnTheScreen();
  });

  it("counts this month once its check-in is done or every account has a figure", async () => {
    // November's balances are saved too, the same as October's, but for the first account's.
    const h = twoYears();
    const november = h.details
      .filter((d) => d.year === 2026 && d.month === 10)
      .map((d) => ({ ...d, id: d.id + 1000, month: 11 }));
    const saved = { ...h, details: [...h.details, ...november.slice(1)] };
    // One account has no figure and the check-in is not completed: the year still runs to October.
    await open(saved);
    expect(await screen.findByLabelText(/^Net worth change in 2026 so far/)).toHaveTextContent(
      /August 2025 to October 2026/,
    );
    await screen.unmount();
    const done = { ...h.checkIns, latestCompletedMonth: "2026-11" };
    const every = { ...h, details: [...h.details, ...november] };
    for (const counted of [{ ...saved, checkIns: done }, every]) {
      await open(counted);
      expect(await screen.findByLabelText(/^Net worth change in 2026 so far/)).toHaveTextContent(
        /August 2025 to November 2026/,
      );
      await screen.unmount();
    }
  });

  it("shows the year picked: its change, charts, accounts and the years in order", async () => {
    await open(twoYears());
    const user = userEvent.setup();
    await user.press(await screen.findByTestId("your-year-select"));
    await user.press(await screen.findByTestId("your-year-select-option-2025"));
    // Three steps of £2,575 from May's 215,950 to August's 223,675.
    expect(
      await screen.findByLabelText("Net worth change in 2025, plus £7,725, May to August 2025."),
    ).toBeOnTheScreen();
    expect(screen.getByTestId("your-year-chart").props.accessibilityLabel).toBe(
      "Net worth by month. Your net worth each month, May 2025 to December 2025. Filled dots mark recorded months. The open dot is a month with no check-in.",
    );
    expect(screen.getByTestId("your-year-own")).toBeOnTheScreen();
    expect(screen.getByTestId("your-year-owe")).toBeOnTheScreen();
    await user.press(screen.getByTestId("your-year-accounts-toggle"));
    // Three months of £550 off the mortgage: 186,000 + 550 * 6 = 189,300 in May, 187,650 in August.
    const mortgage = screen.getByLabelText(/^Residential mortgage \(owed\)/);
    expect(mortgage).toHaveTextContent(/\+\u2060£1,650/);
    expect(mortgage).toHaveTextContent(/August 2025.*£187,650/);
    expect(mortgage).toHaveTextContent(/May 2025: £189,300/);
    await user.press(screen.getByTestId("your-year-years-data-toggle"));
    expect(
      screen
        .getAllByTestId(/^your-year-year-rows-row-\d+$/)
        .map((r) => stringProp(r, "accessibilityLabel")),
    ).toEqual([
      "2025, £223,675, Change +\u2060£7,725, August 2025",
      "2026 so far, £228,825, Change +\u2060£5,150, October 2026",
    ]);
  });

  it("saves a hidden part to the profile, and shows it no more", async () => {
    const h = threeYears();
    const api = await open(h, {
      "PATCH /user-profile": (body: object) => {
        h.profile = { ...h.profile, ...body };
        return h.profile;
      },
    });
    const user = userEvent.setup();
    expect(await screen.findByTestId("your-year-bars")).toBeOnTheScreen();
    await user.press(screen.getByTestId("your-year-parts-toggle"));
    await user.press(screen.getByTestId("your-year-parts-years"));
    await waitFor(() => expect(screen.queryByTestId("your-year-bars")).toBeNull());
    expect(api.calls.find((c) => c.method === "PATCH")?.body).toEqual({
      yourYearHidden: ["years"],
    });
  });

  it("offers what shows straight after the page's description, before the year and its change", async () => {
    await open(twoYears());
    await screen.findByTestId("your-year-hero");
    const order = screen
      .getAllByTestId(/^your-year-(parts-toggle|field|hero|years)$/)
      .map((node) => stringProp(node, "testID"));
    expect(order).toEqual([
      "your-year-parts-toggle",
      "your-year-field",
      "your-year-hero",
      "your-year-years",
    ]);
  });

  it("puts a part back and says so when the choice cannot be saved", async () => {
    await open(threeYears(), { "PATCH /user-profile": () => fail("client", 400) });
    const user = userEvent.setup();
    await user.press(await screen.findByTestId("your-year-parts-toggle"));
    await user.press(screen.getByTestId("your-year-parts-years"));
    await user.press(screen.getByTestId("your-year-parts-toggle"));
    // Still said with the drawer closed.
    expect(screen.queryByTestId("your-year-parts-years")).toBeNull();
    expect(await screen.findByTestId("your-year-parts-error")).toHaveTextContent(
      "We could not save that choice. Try again.",
    );
    expect(screen.getByTestId("your-year-bars")).toBeOnTheScreen();
  });

  it("leaves out the parts hidden on the website, and says nothing of them", async () => {
    const h = twoYears();
    h.profile = { ...h.profile, yourYearHidden: ["accounts", "years"] };
    await open(h);
    expect(await screen.findByTestId("your-year-hero")).toBeOnTheScreen();
    expect(screen.queryByTestId("your-year-bars")).toBeNull();
    expect(screen.queryByTestId("your-year-accounts-toggle")).toBeNull();
  });

  it("with one month recorded says what is needed, never £0", async () => {
    await open(household([{ name: "Savings", type: "Saving", balance: 500, oct: 500 }]));
    expect(await screen.findByTestId("your-year-hero-empty")).toHaveTextContent(
      /One month recorded/,
    );
    expect(screen.getByTestId("your-year-few-months")).toBeOnTheScreen();
    expect(screen.queryByTestId("your-year-select")).toBeNull();
    expect(screen.queryByText("£0")).toBeNull();
  });

  it("with nothing recorded says a year shows once a month is", async () => {
    await open(household([{ name: "Savings", type: "Saving", balance: 500 }]));
    expect(await screen.findByTestId("your-year-empty")).toBeOnTheScreen();
    expect(screen.queryByTestId("your-year-parts")).toBeNull();
  });
});

import { act, render, screen, userEvent } from "@testing-library/react-native";
import { fail, fakeApi, withApi } from "../../data/fakeApi";
import { renterHousehold } from "../../features/budget/budgetTestData";
import { NOW, routes } from "../../features/check-in/checkInTestData";
import { bodyField } from "../../testing/bodies";
import { expectScreenHoldsAtDoubleText } from "../../testing/screenTextScale";
import { HideAmountsChoiceContext } from "../../theme/hideAmounts";
import { YearPlan } from "./YearPlan";

const OPEN = { "GET /features": () => ({ features: ["yearPlan", "moneyInOut"] }) };

async function open({ h = renterHousehold(), overrides = {}, offline = false, hide = false } = {}) {
  const api = fakeApi(routes(h, { ...OPEN, ...overrides }));
  const onOpenBudget = jest.fn();
  const { ui } = withApi(
    <HideAmountsChoiceContext.Provider value={{ on: hide, setOn: jest.fn() }}>
      <YearPlan
        offline={offline}
        onOpenBudget={onOpenBudget}
        onSignOut={jest.fn()}
        marketingOrigin="https://m.test.invalid"
        now={NOW}
      />
    </HideAmountsChoiceContext.Provider>,
    api.client,
  );
  await render(ui);
  return { api, onOpenBudget };
}

describe("YearPlan", () => {
  beforeEach(() => jest.useFakeTimers({ now: NOW() }));
  afterEach(() => jest.useRealTimers());

  it("shows where the year could end and the twelve months of the saved budget", async () => {
    await open();
    // £150 a month saved, from December 2026 to October 2027: 11 x 150. Left over: 11 x 125.
    expect(
      await screen.findByLabelText(/^Where the year could end, Estimate, £1,650/),
    ).toBeOnTheScreen();
    expect(screen.getByText("Left over by the end of October 2027")).toBeOnTheScreen();
    expect(screen.getByText("£1,375")).toBeOnTheScreen();
    expect(screen.getByLabelText("November 2026, £125 left over, This month")).toBeOnTheScreen();
    expect(await screen.findByTestId("money-in-out")).toBeOnTheScreen();
  });

  it("saves the month the year starts, and shows the twelve months from it", async () => {
    const { api } = await open({
      overrides: {
        "PATCH /user-profile": () => ({ ...renterHousehold().profile, yearStartMonth: 1 }),
      },
    });
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    await user.press(await screen.findByTestId("year-plan-start"));
    await user.press(await screen.findByTestId("year-plan-start-option-1"));
    expect(await screen.findByText("January to December 2026")).toBeOnTheScreen();
    const patch = api.calls.find((call) => call.method === "PATCH");
    expect(bodyField(patch?.body, "yearStartMonth")).toBe(1);
  });

  it("moves to the year after and back", async () => {
    await open();
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    await user.press(await screen.findByRole("button", { name: "The year after" }));
    expect(screen.getByText("November 2027 to October 2028")).toBeOnTheScreen();
    await user.press(screen.getByRole("button", { name: "The year before" }));
    expect(screen.getByText("November 2026 to October 2027")).toBeOnTheScreen();
  });

  it("leaves money in and out off while its switch is off", async () => {
    await open({ overrides: { "GET /features": () => ({ features: ["yearPlan"] }) } });
    await screen.findByTestId("year-plan-months");
    await act(async () => undefined);
    expect(screen.queryByTestId("money-in-out")).toBeNull();
  });

  it("draws no amount where amounts are hidden", async () => {
    await open({ hide: true });
    await screen.findByTestId("money-in-out");
    expect(screen.queryByText(/£\d/)).toBeNull();
    expect(screen.queryAllByTestId("year-plan-bar", { includeHiddenElements: true })).toEqual([]);
  });

  it("sends an empty budget to Budget, and a failed read to Try again", async () => {
    const { onOpenBudget } = await open({ h: renterHousehold([]) });
    await userEvent
      .setup({ advanceTimers: jest.advanceTimersByTime })
      .press(await screen.findByTestId("year-plan-to-budget"));
    expect(onOpenBudget).toHaveBeenCalled();
    await screen.unmount();
    await open({ overrides: { "GET /budget-entries": () => fail("bad-response") } });
    expect(await screen.findByTestId("year-plan-retry")).toBeOnTheScreen();
  });

  it("holds at 200% text", async () => {
    await expectScreenHoldsAtDoubleText(
      fakeApi(routes(renterHousehold(), OPEN)),
      <YearPlan
        onOpenBudget={jest.fn()}
        onSignOut={jest.fn()}
        marketingOrigin="https://m.test.invalid"
        now={NOW}
      />,
      { readyTestID: "money-in-out" },
    );
  });
});

import { act, render, screen, userEvent } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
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
  const onOpenTry = jest.fn();
  const { ui } = withApi(
    <HideAmountsChoiceContext.Provider value={{ on: hide, setOn: jest.fn() }}>
      <YearPlan
        offline={offline}
        onOpenBudget={onOpenBudget}
        onOpenTry={onOpenTry}
        onSignOut={jest.fn()}
        marketingOrigin="https://m.test.invalid"
        now={NOW}
      />
    </HideAmountsChoiceContext.Provider>,
    api.client,
  );
  await render(ui);
  return { api, onOpenBudget, onOpenTry };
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
    expect(screen.getByText("Left over from December 2026 to October 2027")).toBeOnTheScreen();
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
    const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
    await open();
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    await user.press(await screen.findByRole("button", { name: "The year after" }));
    expect(announce).toHaveBeenLastCalledWith("November 2027 to October 2028");
    expect(screen.getByText("November 2027 to October 2028")).toBeOnTheScreen();
    await user.press(screen.getByRole("button", { name: "The year before" }));
    expect(screen.getByText("November 2026 to October 2027")).toBeOnTheScreen();
  });

  it("says why left over is not known when no money comes in", async () => {
    const h = renterHousehold();
    await open({
      h: {
        ...h,
        profile: { ...h.profile, annualSalary: null, monthlyTakeHome: null },
        budgetEntries: h.budgetEntries.filter((row) => !row.isIncome),
      },
      hide: true,
    });
    expect(await screen.findByText(/^There is no money in on your budget/)).toBeOnTheScreen();
    expect(await screen.findByLabelText("Left over, Not set")).toBeOnTheScreen();
    expect(screen.getByLabelText("Money in, Not set")).toBeOnTheScreen();
  });

  it("leaves money in and out off while its switch is off", async () => {
    await open({ overrides: { "GET /features": () => ({ features: ["yearPlan"] }) } });
    await screen.findByTestId("year-plan-months");
    await act(async () => undefined);
    expect(screen.queryByTestId("money-in-out")).toBeNull();
  });

  it("offers things to try only while plans are open, last on the page", async () => {
    await open();
    await screen.findByTestId("money-in-out");
    expect(screen.queryByTestId("things-to-try")).toBeNull();
    await screen.unmount();
    const { onOpenTry } = await open({
      overrides: { "GET /features": () => ({ features: ["yearPlan", "plans"] }) },
    });
    await userEvent
      .setup({ advanceTimers: jest.advanceTimersByTime })
      .press(await screen.findByTestId("try-pause"));
    expect(onOpenTry).toHaveBeenCalledWith("pause");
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
        onOpenTry={jest.fn()}
        onSignOut={jest.fn()}
        marketingOrigin="https://m.test.invalid"
        now={NOW}
      />,
      { readyTestID: "money-in-out" },
    );
  });
});

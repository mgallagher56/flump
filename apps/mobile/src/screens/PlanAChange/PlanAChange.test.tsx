import type { PlanDto } from "@flump/api-contract";
import { NEXT_YEARS } from "@flump/copy/nextFewYears";
import { PLAN_A_CHANGE } from "@flump/copy/planAChange";
import { act, cleanup, render, screen, userEvent } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { Alert } from "react-native";
import { PLANS_PHONE } from "../../copy/plans";
import { fail, fakeApi, withApi } from "../../data/fakeApi";
import type { FakeRoute } from "../../data/fakeApi";
import { queryKeys } from "../../data/queryKeys";
import { PLAN_ID, savedPlan } from "../../data/savedPlansTestData";
import { RENTER_BUDGET, renterHousehold } from "../../features/budget/budgetTestData";
import { NOW, routes } from "../../features/check-in/checkInTestData";
import type { Household } from "../../features/check-in/checkInTestData";
import { answerAlert } from "../../testing/answerAlert";
import { everyString } from "../../testing/everyString";
import { expectScreenHoldsAtDoubleText } from "../../testing/screenTextScale";
import { HideAmountsChoiceContext } from "../../theme/hideAmounts";
import { PlanAChange } from "./PlanAChange";

const MOVING = savedPlan({
  id: "77777777-7777-4777-8777-777777777702",
  name: "Moving home",
});
const settle = () => act(async () => jest.advanceTimersByTimeAsync(0));
const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
const press = async (testID: string) => {
  await user().press(screen.getByTestId(testID));
  await settle();
};

let alert: jest.SpyInstance;

function apiWith(
  plans: ReadonlyArray<PlanDto>,
  over: Record<string, FakeRoute> = {},
  h: Household = renterHousehold(),
) {
  return fakeApi(routes(h, { "GET /plans": () => ({ plans }), ...over }));
}

function page(over: { offline?: boolean } = {}) {
  const links = {
    onOpenBudget: jest.fn(),
    onNewPlan: jest.fn(),
    onOpenPlan: jest.fn(),
    onOpenPage: jest.fn(),
    onOpenPlus: jest.fn(),
    onSignOut: jest.fn(),
  };
  const element = (
    <PlanAChange
      {...links}
      offline={over.offline ?? false}
      marketingOrigin="https://m.test.invalid"
      now={NOW}
    />
  );
  return { links, element };
}

async function show(
  api: ReturnType<typeof fakeApi>,
  { offline = false, wrap = (ui: ReactElement) => ui } = {},
) {
  const { links, element } = page({ offline });
  const { ui, queryClient } = withApi(element, api.client);
  await render(wrap(ui));
  await settle();
  return { ...links, queryClient };
}

beforeEach(() => {
  jest.useFakeTimers();
  alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
});
afterEach(async () => {
  await cleanup();
  jest.runOnlyPendingTimers();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const dates = () =>
  screen
    .getAllByRole("link")
    .map((row) => String(row.props.accessibilityLabel))
    .filter((label) => label.endsWith("."));
const withBill = () => {
  const h = renterHousehold([
    ...RENTER_BUDGET,
    { name: "Car insurance", category: "bills", amount: 480, frequency: "annual" },
  ]);
  const budgetEntries = h.budgetEntries.map((entry) =>
    entry.name === "Car insurance" ? { ...entry, dueMonths: [4] } : entry,
  );
  return { ...h, budgetEntries };
};
const goalsDown = { "GET /account-goals": () => fail("server", 500) };

const showDates = async (over: Record<string, FakeRoute>) => {
  const plus = { "GET /me/entitlements": () => ({ plus: true, until: null, source: null }) };
  const opened = await show(apiWith([], { ...plus, ...over }, withBill()));
  await act(async () => jest.advanceTimersByTimeAsync(50));
  return opened;
};

describe("Plan a change", () => {
  it("lists each plan with its changes and when it was last edited", async () => {
    const { onOpenPlan, onNewPlan } = await show(apiWith([savedPlan(), MOVING]));
    expect(screen.getByText(PLAN_A_CHANGE.intro)).toBeOnTheScreen();
    expect(screen.getByText(PLAN_A_CHANGE.unchanged)).toBeOnTheScreen();
    expect(screen.getByRole("header", { name: "New sofa" })).toBeOnTheScreen();
    expect(screen.getAllByText("Sofa: £900 in February 2027")).toHaveLength(2);
    expect(screen.getAllByText("Last edited 12 Nov 2026")).toHaveLength(2);
    expect(screen.getByText("Guidance, not advice.")).toBeOnTheScreen();
    await user().press(screen.getByRole("link", { name: "Open New sofa" }));
    expect(onOpenPlan).toHaveBeenCalledWith(PLAN_ID);
    await user().press(screen.getByRole("button", { name: PLAN_A_CHANGE.newPlan }));
    expect(onNewPlan).toHaveBeenCalledTimes(1);
  });

  describe("the dates ahead", () => {
    it("lists the saved months and opens the page a row comes from", async () => {
      const { onOpenBudget } = await showDates({});
      expect(dates()).toEqual(["April, Car insurance is due."]);
      await user().press(screen.getByRole("link", { name: "April, Car insurance is due." }));
      expect(onOpenBudget).toHaveBeenCalledTimes(1);
    });

    it("says when the goals did not load, and still lists the rest", async () => {
      await showDates(goalsDown);
      expect(screen.queryByText(/Car insurance/)).toBeNull();
      await act(async () => jest.advanceTimersByTimeAsync(10_000));
      expect(screen.getByText(NEXT_YEARS.goalsFailed)).toBeOnTheScreen();
      expect(dates()).toEqual(["April, Car insurance is due."]);
    });

    it("offline with no goals read, says so and lists the saved months", async () => {
      const api = apiWith([], {}, withBill());
      const { ui, queryClient } = withApi(page().element, api.client);
      await render(ui);
      await act(async () => jest.advanceTimersByTimeAsync(50));
      queryClient.removeQueries({ queryKey: queryKeys.accountGoals() });
      await screen.rerender(withApi(page({ offline: true }).element, api.client, queryClient).ui);
      await settle();
      expect(screen.getByText(NEXT_YEARS.goalsFailed)).toBeOnTheScreen();
      expect(dates()).toEqual(["April, Car insurance is due."]);
    });

    it("keeps the list while goals that did not load are read again", async () => {
      const { queryClient } = await showDates(goalsDown);
      await act(async () => jest.advanceTimersByTimeAsync(10_000));
      await act(async () => {
        void queryClient.refetchQueries({ queryKey: queryKeys.accountGoals() });
        await jest.advanceTimersByTimeAsync(50);
      });
      expect(dates()).toEqual(["April, Car insurance is due."]);
    });

    it("without Flump Plus shows the line and the way to it, and no guidance line", async () => {
      const { onOpenPlus } = await showDates({
        "GET /me/entitlements": () => ({ plus: false, until: null, source: null }),
      });
      expect(screen.queryByText(/Car insurance/)).toBeNull();
      expect(screen.queryByText("Guidance, not advice.")).toBeNull();
      await user().press(screen.getByRole("link", { name: NEXT_YEARS.plusLink }));
      expect(onOpenPlus).toHaveBeenCalledTimes(1);
    });
  });

  it("says there are no plans yet, and offers a new one", async () => {
    await show(apiWith([]));
    expect(screen.getByText(PLAN_A_CHANGE.noPlans)).toBeOnTheScreen();
    expect(screen.getByTestId("plans-new")).toBeOnTheScreen();
  });

  it("with no budget, sends the person to Budget and offers no new plan", async () => {
    const { onOpenBudget } = await show(apiWith([], {}, renterHousehold([])));
    expect(screen.getByText(PLAN_A_CHANGE.noBudget)).toBeOnTheScreen();
    expect(screen.queryByTestId("plans-new")).not.toBeOnTheScreen();
    await user().press(screen.getByRole("button", { name: PLAN_A_CHANGE.goToBudget }));
    expect(onOpenBudget).toHaveBeenCalledTimes(1);
  });

  it("says when the plans do not load, and tries again", async () => {
    let down = true;
    await show(
      apiWith([], {
        "GET /plans": () => {
          if (down) {
            fail("server", 500);
          }
          return { plans: [savedPlan()] };
        },
      }),
    );
    await act(async () => jest.advanceTimersByTimeAsync(60_000));
    expect(screen.getByText(PLANS_PHONE.loadErrorHeading)).toBeOnTheScreen();
    down = false;
    await press("plan-a-change-retry");
    expect(screen.getByRole("header", { name: "New sofa" })).toBeOnTheScreen();
  });

  it("renames a plan with its changes as they are", async () => {
    const api = apiWith([savedPlan()], {
      [`PUT /plans/${PLAN_ID}`]: () => ({ plan: savedPlan({ name: "Sofa bed" }) }),
    });
    await show(api);
    await user().press(screen.getByRole("button", { name: "Rename, copy or delete New sofa" }));
    await press("plan-rename");
    const name = screen.getByTestId("plan-name-form-name");
    expect(name.props.value).toBe("New sofa");
    await user().clear(name);
    await press("plan-name-form-save");
    expect(screen.getByText(PLAN_A_CHANGE.nameProblem)).toBeOnTheScreen();
    await user().type(name, "Sofa bed");
    await press("plan-name-form-save");
    expect(api.calls.filter(({ method }) => method === "PUT")).toEqual([
      expect.objectContaining({ body: { name: "Sofa bed", changes: savedPlan().changes } }),
    ]);
    expect(screen.getByText(PLAN_A_CHANGE.saved)).toBeOnTheScreen();
    expect(screen.getByRole("header", { name: "Sofa bed" })).toBeOnTheScreen();
  });

  it("copies a plan with changes of its own, and says when the free limit is reached", async () => {
    const api = apiWith([savedPlan()], {
      "POST /plans": () => fail("client", 403, "plan_limit_reached"),
    });
    await show(api);
    await press(`plan-${PLAN_ID}-more`);
    await press("plan-copy");
    expect(screen.getByTestId("plan-name-form-name").props.value).toBe("Copy of New sofa");
    expect(screen.queryByTestId("plan-name-form-at-limit")).not.toBeOnTheScreen();
    await press("plan-name-form-save");
    const [sent] = api.calls.filter(({ method }) => method === "POST");
    expect(sent?.body).toMatchObject({ name: "Copy of New sofa", changes: [{ name: "Sofa" }] });
    expect(JSON.stringify(sent?.body)).not.toContain(savedPlan().changes[0]?.id);
    expect(screen.getByText(PLAN_A_CHANGE.atLimit(1))).toBeOnTheScreen();
    expect(screen.getByTestId("plan-name-form-name").props.value).toBe("Copy of New sofa");
  });

  it("deletes a plan only once confirmed", async () => {
    const plans = [savedPlan(), MOVING];
    const api = apiWith(plans, {
      [`DELETE /plans/${PLAN_ID}`]: () => {
        plans.shift();
        return { id: PLAN_ID };
      },
    });
    await show(api);
    await press(`plan-${PLAN_ID}-more`);
    await press("plan-delete");
    expect(alert).toHaveBeenLastCalledWith(
      "Delete New sofa?",
      PLAN_A_CHANGE.deleteDetail,
      expect.anything(),
      expect.anything(),
    );
    await answerAlert(alert, "Cancel");
    expect(api.calls.filter(({ method }) => method === "DELETE")).toEqual([]);
    await press("plan-delete");
    await answerAlert(alert, PLAN_A_CHANGE.delete);
    await settle();
    expect(api.calls.filter(({ method }) => method === "DELETE")).toHaveLength(1);
    expect(screen.getByText(PLAN_A_CHANGE.deleted)).toBeOnTheScreen();
    expect(screen.queryByRole("header", { name: "New sofa" })).not.toBeOnTheScreen();
    expect(screen.getByRole("header", { name: "Moving home" })).toBeOnTheScreen();
  });

  it("keeps the plan and says so when the delete fails", async () => {
    await show(apiWith([savedPlan()], { [`DELETE /plans/${PLAN_ID}`]: () => fail("server", 500) }));
    await press(`plan-${PLAN_ID}-more`);
    await press("plan-delete");
    await answerAlert(alert, PLAN_A_CHANGE.delete);
    await settle();
    expect(screen.getByText(PLANS_PHONE.deleteFailed)).toBeOnTheScreen();
  });

  it("offline: the plans can be opened, and none can be renamed, copied or deleted", async () => {
    const api = apiWith([savedPlan()]);
    const { ui, queryClient } = withApi(page().element, api.client);
    await render(ui);
    await settle();
    await screen.rerender(withApi(page({ offline: true }).element, api.client, queryClient).ui);
    await settle();
    expect(screen.getByText(PLAN_A_CHANGE.offline)).toBeOnTheScreen();
    expect(screen.getByRole("link", { name: "Open New sofa" })).toBeEnabled();
    await press(`plan-${PLAN_ID}-more`);
    expect(screen.getByTestId("plan-manage-offline")).toBeOnTheScreen();
    for (const row of ["plan-rename", "plan-copy", "plan-delete"]) {
      expect(screen.getByTestId(row)).toBeDisabled();
    }
  });

  it("Hide amounts hides the figures in the words and the labels", async () => {
    await show(apiWith([savedPlan()]), {
      wrap: (ui) => (
        <HideAmountsChoiceContext.Provider value={{ on: true, setOn: jest.fn() }}>
          {ui}
        </HideAmountsChoiceContext.Provider>
      ),
    });
    expect(screen.getByLabelText("Sofa: Hidden in February 2027")).toBeOnTheScreen();
    expect(everyString().filter((text) => /£\d|900/.test(text))).toEqual([]);
  });

  it("holds at 200% text on a narrow phone", async () => {
    await expectScreenHoldsAtDoubleText(apiWith([savedPlan(), MOVING]), page().element, {
      narrow: true,
      readyTestID: `plan-${PLAN_ID}`,
    });
  });
});

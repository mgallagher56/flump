import type { PlanChange, PlanDto } from "@flump/api-contract";
import { ZONE } from "@flump/copy/pay";
import { TRY_PLUS_NOTE } from "@flump/copy/plan";
import { PLAN_A_CHANGE, PLAN_RESULT, PLAN_STARTER_NAME, PLAN_USE } from "@flump/copy/planAChange";
import { PLAN_FORM_PROBLEM } from "@flump/copy/planAChangeForms";
import { THINGS_TO_TRY } from "@flump/copy/thingsToTry";
import { PLAN_STARTERS } from "@flump/finance-engine/plans";
import type { PlanTry } from "@flump/finance-engine/plans";
import { act, cleanup, render, screen, userEvent, within } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { AccessibilityInfo } from "react-native";
import { SETTLE_MS } from "../../components/ToolOutcome/ToolOutcome";
import { PLANS_PHONE } from "../../copy/plans";
import { fail, fakeApi, testQueryClient, withApi } from "../../data/fakeApi";
import type { FakeRoute } from "../../data/fakeApi";
import { OutboxProvider } from "../../data/OutboxProvider";
import { PLAN_ID, savedPlan, SOFA } from "../../data/savedPlansTestData";
import { renterHousehold } from "../../features/budget/budgetTestData";
import { NOW, routes } from "../../features/check-in/checkInTestData";
import type { Household } from "../../features/check-in/checkInTestData";
import { savedFrom } from "../../testing/bodies";
import { everyString } from "../../testing/everyString";
import { stringProp } from "../../testing/hostTree";
import { memoryOutboxDevice } from "../../testing/outboxDevice";
import { layOutScreen } from "../../testing/pageWidth";
import { expectScreenHoldsAtDoubleText } from "../../testing/screenTextScale";
import { viewStyle } from "../../testing/styles";
import { HideAmountsChoiceContext } from "../../theme/hideAmounts";
import { PlanEditor } from "./PlanEditor";

const settle = () => act(async () => jest.advanceTimersByTimeAsync(0));
const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
const press = async (testID: string) => {
  await user().press(screen.getByTestId(testID));
  await settle();
};
const type = (testID: string, text: string) => user().type(screen.getByTestId(testID), text);
const pick = async (field: string, option: string) => {
  await press(`plan-change-form-${field}`);
  await press(`plan-change-form-${field}-option-${option}`);
};
const valueOf = (testID: string) => stringProp(screen.getByTestId(testID), "value");
const onRow = (part: string, id = SOFA.id) => `plan-change-${id}-${part}`;
const ofMethod = (api: ReturnType<typeof fakeApi>, method: string) =>
  api.calls.filter((call) => call.method === method);

const rowId = (h: Household, name: string) => {
  const row = h.budgetEntries.find((entry) => entry.name === name);
  if (!row) {
    throw new Error(`no budget line called ${name}`);
  }
  return row.id;
};
const EATING_ID = "77777777-7777-4777-8777-777777777751";
const lessEatingOut = (h: Household): PlanChange => ({
  id: EATING_ID,
  kind: "amount",
  line: { entryId: rowId(h, "Eating out") },
  lineName: "Eating out",
  to: { amount: 40, frequency: "monthly" },
  fromMonth: "2027-02",
  toMonth: null,
});

function apiWith(
  h: Household,
  plans: ReadonlyArray<PlanDto> = [savedPlan()],
  over: Record<string, FakeRoute> = {},
) {
  return fakeApi(routes(h, { "GET /plans": () => ({ plans }), ...over }));
}

function page(
  id: string | null,
  offline = false,
  tryOption: PlanTry | null = null,
  asksNextYear = false,
) {
  const links = {
    onSignOut: jest.fn(),
    onOpenBudget: jest.fn(),
    onOpenPlans: jest.fn(),
    onUnsaved: jest.fn(),
    onOpenIncome: jest.fn(),
    onOpenMortgage: jest.fn(),
    onOpenAccount: jest.fn(),
    onOpenRetirement: jest.fn(),
    onOpenChildcare: jest.fn(),
  };
  const element = (
    <PlanEditor
      {...links}
      id={id}
      tryOption={tryOption}
      asksNextYear={asksNextYear}
      offline={offline}
      marketingOrigin="https://m.test.invalid"
      now={NOW}
    />
  );
  return { links, element };
}

async function show(
  api: ReturnType<typeof fakeApi>,
  id: string | null = PLAN_ID,
  wrap = (ui: ReactElement) => ui,
) {
  const { links, element } = page(id);
  const { ui, queryClient } = withApi(element, api.client);
  await render(wrap(ui));
  await settle();
  return { ...links, queryClient };
}

async function addBoiler(amount = "3000") {
  await press("plan-add");
  await press("plan-starter-bigCost");
  await type("plan-change-form-name", "Boiler");
  await pick("from-month", "03");
  await press("plan-change-form-way-once");
  await type("plan-change-form-amount", amount);
}

async function newPayForm(over: Record<string, FakeRoute> = {}, h = renterHousehold()) {
  const links = await show(apiWith(h, [], over), null);
  await press("plan-add");
  await press("plan-starter-newPay");
  await press(`plan-change-form-line-${rowId(h, "Salary after tax")}`);
  await press("plan-change-form-newPayBy-salary");
  await type("plan-change-form-salary", "40000");
  return links;
}

const heardFrom = () => {
  const announce = jest
    .spyOn(AccessibilityInfo, "announceForAccessibility")
    .mockImplementation(() => undefined);
  announce.mockClear();
  return async () => {
    await act(async () => jest.advanceTimersByTimeAsync(SETTLE_MS));
    const heard = announce.mock.calls.map(([words]) => words);
    announce.mockClear();
    return heard;
  };
};

const results = (heard: ReadonlyArray<string>) =>
  heard.filter((words) => /Left over|left over|set aside by|Take-home pay/.test(words));

const flow = () => viewStyle(screen.getByTestId("plan-split").props.style).flexDirection;
const hidden = (ui: ReactElement) => (
  <HideAmountsChoiceContext.Provider value={{ on: true, setOn: jest.fn() }}>
    {ui}
  </HideAmountsChoiceContext.Provider>
);

beforeEach(() => {
  jest.useFakeTimers();
});
afterEach(async () => {
  await cleanup();
  jest.runOnlyPendingTimers();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const openTry = async (option: PlanTry, plus: boolean | null, h = renterHousehold()) => {
  const api = apiWith(h, [], {
    "GET /features": () => ({ features: ["plans", "plus"] }),
    "GET /me/entitlements": () =>
      plus === null ? fail("server", 500) : { plus, until: null, source: null },
  });
  await render(withApi(page(null, false, option).element, api.client).ui);
  await settle();
  await settle();
  return api;
};

describe("a new plan opened from things you could try", () => {
  it("opens the one form empty, and says what the finished form does", async () => {
    const h = renterHousehold();
    await openTry("newAmount", true, h);
    expect(screen.getByLabelText(new RegExp(THINGS_TO_TRY.cost))).toBeOnTheScreen();
    expect(valueOf("plan-change-form-amount")).toBe("");
    await pick("line", rowId(h, "Eating out"));
    await type("plan-change-form-amount", "0");
    expect(screen.queryByTestId("plan-try-result")).toBeNull();
    await pick("from-month", "03");
    expect(
      within(screen.getByTestId("plan-try-result")).getByText(
        /^With this change, £[\d,]+ is left over in the next 12 months\. That is £[\d,]+ more than your figures\.$/,
      ),
    ).toBeOnTheScreen();
  });

  it("reads the result out once, and not again when the change is added", async () => {
    const h = renterHousehold();
    const heard = heardFrom();
    await openTry("newAmount", true, h);
    await pick("line", rowId(h, "Eating out"));
    await type("plan-change-form-amount", "0");
    await pick("from-month", "03");
    expect(results(await heard())).toEqual([
      expect.stringMatching(/^Illustration\. With this change, £[\d,]+ is left over in the next/),
    ]);
    await press("plan-change-form-submit");
    expect(screen.queryByTestId("plan-change-form")).toBeNull();
    expect(results(await heard())).toEqual([]);
  });

  it("reads each new amount set aside, though no left over is known without pay", async () => {
    const h = renterHousehold([{ name: "Rainy day", category: "savings", amount: 150 }]);
    const heard = heardFrom();
    await openTry("setAside", true, {
      ...h,
      profile: { ...h.profile, annualSalary: null, monthlyTakeHome: null },
    });
    await pick("line", rowId(h, "Rainy day"));
    await pick("from-month", "03");
    await type("plan-change-form-amount", "20");
    const [first] = results(await heard());
    expect(first).toMatch(/is set aside by the end of/);
    await type("plan-change-form-amount", "200");
    const [second] = results(await heard());
    expect(second).toMatch(/is set aside by the end of/);
    expect(second).not.toBe(first);
  });

  it("shows the one Flump Plus note without Plus, beside every other change", async () => {
    await openTry("pause", false);
    expect(screen.getByText(TRY_PLUS_NOTE)).toBeOnTheScreen();
    expect(screen.queryByTestId("plan-change-form")).toBeNull();
    expect(screen.getByTestId("plan-add")).toBeOnTheScreen();
  });

  it("keeps what was typed when the connection drops and comes back", async () => {
    const api = apiWith(renterHousehold(), [], {
      "GET /features": () => new Promise(() => {}),
    });
    const { ui, queryClient } = withApi(page(null, true, "extraMoney").element, api.client);
    await render(ui);
    await settle();
    await type("plan-change-form-amount", "250");
    const online = page(null, false, "extraMoney").element;
    await screen.rerender(withApi(online, api.client, queryClient).ui);
    await settle();
    expect(valueOf("plan-change-form-amount")).toBe("250");
  });

  it("opens the form when Flump Plus could not be read", async () => {
    await openTry("pause", null);
    expect(screen.getByTestId("plan-change-form")).toBeOnTheScreen();
  });

  it("says plainly that no line fits, with nothing to add", async () => {
    await openTry("moveOneOff", true);
    expect(screen.getByText(THINGS_TO_TRY.noLine)).toBeOnTheScreen();
    expect(screen.queryByTestId("plan-change-form-submit")).toBeNull();
  });
});

const openNextYear = async (features: ReadonlyArray<string>, asks = true) => {
  const h = renterHousehold();
  const api = apiWith(h, [], { "GET /features": () => ({ features }) });
  await render(withApi(page(null, false, null, asks).element, api.client).ui);
  await settle();
  await settle();
  return h;
};

describe("Plan next year", () => {
  it("opens from its link, shows the year as it is typed, and adds every answer at once", async () => {
    const h = await openNextYear(["plans", "nextYearPlan"]);
    const pay = `plan-change-form-next-${rowId(h, "Salary after tax")}`;
    await press("plan-change-form-submit");
    expect(screen.getByText(PLAN_FORM_PROBLEM.nextYearNothing)).toBeOnTheScreen();
    await press(`${pay}-changes`);
    await press("plan-change-form-submit");
    expect(screen.getByText("Enter an amount. It can be 0.")).toBeOnTheScreen();
    await type(`${pay}-amount`, "2185");
    await press(`${pay}-from`);
    await press(`${pay}-from-option-2027-07`);
    // 125 a month left over is 1,500 a year. 100 more for the 6 months from July is 600.
    expect(
      within(screen.getByTestId("plan-change-form-next-yours")).getByLabelText("Left over, £1,500"),
    ).toBeOnTheScreen();
    expect(
      within(screen.getByTestId("plan-change-form-next-withPlan")).getByLabelText(
        "Left over, £2,100",
      ),
    ).toBeOnTheScreen();
    await press("plan-change-form-submit");
    expect(screen.queryByTestId("plan-change-form")).toBeNull();
    expect(screen.getByText(/£2,185 a month from July 2027/)).toBeOnTheScreen();
  });

  it("is the first way to start while its switch is on", async () => {
    await openNextYear(["plans", "nextYearPlan"], false);
    await press("plan-add");
    const [first] = within(screen.getByTestId("plan-starters")).getAllByRole("button");
    expect(first?.props.testID).toBe("plan-starter-nextYear");
    await press("plan-starter-nextYear");
    expect(screen.getByText("This plans January 2027 to December 2027.")).toBeOnTheScreen();
  });

  it("is not offered or opened while its switch is off", async () => {
    await openNextYear(["plans"]);
    expect(screen.queryByTestId("plan-change-form")).toBeNull();
    await press("plan-add");
    expect(screen.queryByTestId("plan-starter-nextYear")).toBeNull();
  });
});

describe("a new plan", () => {
  it("offers every way to start, in order, with no result yet", async () => {
    await show(apiWith(renterHousehold()), null);
    expect(screen.getByRole("header", { name: PLAN_A_CHANGE.newPlan })).toBeOnTheScreen();
    expect(screen.getByText(PLAN_A_CHANGE.noChanges)).toBeOnTheScreen();
    expect(screen.queryByTestId("plan-comparison")).not.toBeOnTheScreen();
    expect(screen.queryByTestId("plan-save")).not.toBeOnTheScreen();
    await press("plan-add");
    const starters = within(screen.getByTestId("plan-starters")).getAllByRole("button");
    expect(starters.map((row) => String(row.props.testID))).toEqual([
      "plan-starter-nextYear",
      ...PLAN_STARTERS.map((starter) => `plan-starter-${starter}`),
      "plan-starters-cancel",
    ]);
    expect(screen.getByText(PLAN_STARTER_NAME.incomeStopped)).toBeOnTheScreen();
  });

  it("shows the result as the change is typed, before it is added", async () => {
    const { onUnsaved } = await show(apiWith(renterHousehold()), null);
    await press("plan-add");
    await press("plan-starter-bigCost");
    expect(onUnsaved).toHaveBeenLastCalledWith(false);
    await type("plan-change-form-name", "Boiler");
    expect(onUnsaved).toHaveBeenLastCalledWith(true);
    await pick("from-month", "03");
    await press("plan-change-form-way-once");
    expect(screen.queryByTestId("plan-comparison")).not.toBeOnTheScreen();
    await type("plan-change-form-amount", "3000");
    // Budget: 2,085 in, 1,960 out or saved, so 125 a month and 12 x 125 = 1,500 in a year.
    expect(screen.getByLabelText("Left over, £1,500")).toBeOnTheScreen();
    // 1,500 - 3,000 = -1,500.
    expect(
      screen.getByLabelText("Left over, minus £1,500, £3,000 less than your figures"),
    ).toBeOnTheScreen();
    await press("plan-change-form-submit");
    expect(screen.getByText("Boiler: £3,000 in March 2027")).toBeOnTheScreen();
    expect(screen.getByText(PLAN_A_CHANGE.addAnother)).toBeOnTheScreen();
  });

  it("reads the first result out once typing stops, then each new one", async () => {
    await show(apiWith(renterHousehold()), null);
    await addBoiler("300");
    const heard = heardFrom();
    // 12 x 125 = 1,500 left over in a year. 1,500 - 300 = 1,200, and 1,500 - 3,000 = -1,500.
    expect(await heard()).toEqual(["Illustration. With this plan. Left over: £1,200."]);
    await type("plan-change-form-amount", "0");
    expect(await heard()).toEqual(["Illustration. With this plan. Left over: minus £1,500."]);
  });

  it("reads the new take-home pay out before a month is picked, then the plan with it", async () => {
    const heard = heardFrom();
    await newPayForm();
    const [pay, ...others] = results(await heard());
    expect(others).toEqual([]);
    expect(pay).toMatch(/^Take-home pay, Each month\. Now: £[\d,]+\. New pay: £[\d,]+\.$/);
    await pick("from-month", "03");
    const [both, ...repeats] = results(await heard());
    expect(both?.startsWith(`${pay} Illustration. With this plan. Left over: £`)).toBe(true);
    expect(repeats).toEqual([]);
    await press("plan-change-form-submit");
    expect(results(await heard())).toEqual([]);
  });

  it("works new pay out from the saved pay, and says Guidance, not advice once throughout", async () => {
    const { onOpenRetirement } = await newPayForm();
    // Saved pay £32,000 / 12 = £2,667, and £40,000 / 12 = £3,333.
    expect(screen.getByLabelText("Pay before tax, Now £2,667, New pay £3,333")).toBeOnTheScreen();
    expect(screen.queryByTestId("plan-comparison")).not.toBeOnTheScreen();
    expect(screen.getAllByText(/Guidance, not advice\./)).toHaveLength(1);
    await pick("from-month", "03");
    expect(screen.getByTestId("plan-comparison")).toBeOnTheScreen();
    expect(screen.getAllByText(/Guidance, not advice\./)).toHaveLength(1);
    expect(screen.getByText(ZONE.unverifiedBanner)).toBeOnTheScreen();
    await press("plan-change-form-retirement-link");
    expect(onOpenRetirement).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["closed", () => ({ features: ["plans"] })],
    ["not known", () => fail("server", 500)],
  ] as const)("leaves the Retirement line out while its area is %s", async (_name, features) => {
    await newPayForm({ "GET /features": features });
    expect(screen.getByTestId("plan-change-form-new-pay")).toBeOnTheScreen();
    expect(screen.queryByTestId("plan-change-form-retirement")).not.toBeOnTheScreen();
  });

  it("works the new pay out again when the saved pay changes while the form is open", async () => {
    const h = renterHousehold();
    const { queryClient } = await newPayForm({}, h);
    await pick("from-month", "03");
    const before = within(screen.getByTestId("plan-comparison")).getAllByText(/£/).length;
    expect(before).toBeGreaterThan(0);
    const wholeAmount = h.budgetEntries.find(({ name }) => name === "Salary after tax");
    if (!wholeAmount) {
      throw new Error("no pay line");
    }
    wholeAmount.ownership = "joint";
    await act(async () => queryClient.invalidateQueries());
    await settle();
    expect(screen.queryByTestId("plan-change-form-new-pay")).not.toBeOnTheScreen();
    expect(valueOf("plan-change-form-amount")).toBe("");
    expect(screen.queryByTestId("plan-comparison")).not.toBeOnTheScreen();
  });

  it("outside the UK asks for the take-home pay and the tax on buying instead", async () => {
    const h = renterHousehold();
    await show(apiWith({ ...h, profile: { ...h.profile, country: "IE" } }), null);
    await press("plan-add");
    expect(screen.queryByTestId("plan-starter-selfEmployed")).not.toBeOnTheScreen();
    await press("plan-starter-newPay");
    expect(screen.getByTestId("plan-change-form-amount")).toBeOnTheScreen();
    expect(screen.queryByTestId("plan-change-form-newPayBy")).not.toBeOnTheScreen();
    await press("plan-change-form-cancel");
    await press("plan-add");
    await press("plan-starter-moveHome");
    await press("plan-change-form-homeWay-buy");
    expect(screen.getByTestId("plan-change-form-tax")).toBeOnTheScreen();
    expect(screen.queryByTestId("plan-change-form-place")).not.toBeOnTheScreen();
  });

  it("asks for a name when saved, and sends the plan once named", async () => {
    const api = apiWith(renterHousehold(), [], {
      "POST /plans": (body) => ({ plan: savedFrom(savedPlan(), body) }),
    });
    const { onUnsaved } = await show(api, null);
    await addBoiler();
    await press("plan-change-form-submit");
    await press("plan-save");
    await press("plan-name-form-save");
    expect(screen.getByText(PLAN_FORM_PROBLEM.name)).toBeOnTheScreen();
    expect(ofMethod(api, "POST")).toEqual([]);
    await type("plan-name-form-name", "New boiler");
    await press("plan-name-form-save");
    expect(ofMethod(api, "POST")).toEqual([
      expect.objectContaining({
        body: {
          name: "New boiler",
          changes: [
            expect.objectContaining({
              kind: "add",
              name: "Boiler",
              amount: 3000,
              startMonth: "2027-03",
              endMonth: "2027-03",
            }),
          ],
        },
      }),
    ]);
    expect(screen.getByText(PLAN_A_CHANGE.saved)).toBeOnTheScreen();
    expect(screen.getByRole("header", { name: "New boiler" })).toBeOnTheScreen();
    expect(screen.queryByTestId("plan-save")).not.toBeOnTheScreen();
    expect(onUnsaved).toHaveBeenLastCalledWith(false);
  });

  it("says the free limit by the Save button only once Save is pressed, and keeps the plan", async () => {
    const api = apiWith(renterHousehold(), [savedPlan()], {
      "POST /plans": () => fail("client", 403, "plan_limit_reached"),
    });
    await show(api, null);
    await addBoiler();
    await press("plan-change-form-submit");
    expect(screen.queryByText(PLAN_A_CHANGE.atLimit(1))).not.toBeOnTheScreen();
    await press("plan-save");
    await type("plan-name-form-name", "New boiler");
    expect(screen.queryByText(PLAN_A_CHANGE.atLimit(1))).not.toBeOnTheScreen();
    await press("plan-name-form-save");
    expect(screen.getByText(PLAN_A_CHANGE.atLimit(1))).toBeOnTheScreen();
    expect(valueOf("plan-name-form-name")).toBe("New boiler");
    await press("plan-name-form-cancel");
    expect(screen.getByText("Boiler: £3,000 in March 2027")).toBeOnTheScreen();
  });

  it("with no budget, sends the person to Budget", async () => {
    const { onOpenBudget } = await show(apiWith(renterHousehold([])), null);
    expect(screen.queryByTestId("plan-add")).not.toBeOnTheScreen();
    await press("plan-editor-go-to-budget");
    expect(onOpenBudget).toHaveBeenCalledTimes(1);
  });
});

describe("a saved plan", () => {
  it("reads no result out on arrival", async () => {
    const heard = heardFrom();
    await show(apiWith(renterHousehold()));
    expect(screen.getByTestId("plan-comparison")).toBeOnTheScreen();
    expect(await heard()).toEqual([]);
  });

  it("saves an edited change under the plan's name and version", async () => {
    const api = apiWith(renterHousehold(), [savedPlan()], {
      [`PUT /plans/${PLAN_ID}`]: (body) => ({
        plan: savedFrom(savedPlan({ updatedAt: "2026-11-20T12:00:00.000Z" }), body),
      }),
    });
    await show(api);
    expect(screen.getByRole("header", { name: "New sofa" })).toBeOnTheScreen();
    expect(screen.queryByTestId("plan-save")).not.toBeOnTheScreen();
    await press(onRow("edit"));
    expect(valueOf("plan-change-form-amount")).toBe("900");
    await user().clear(screen.getByTestId("plan-change-form-amount"));
    await type("plan-change-form-amount", "1000");
    await press("plan-change-form-submit");
    await press("plan-save");
    expect(ofMethod(api, "PUT")).toEqual([
      expect.objectContaining({
        body: { name: "New sofa", changes: [{ ...SOFA, amount: 1000 }] },
        ifMatch: `"${savedPlan().updatedAt}"`,
      }),
    ]);
    expect(screen.getByText(PLAN_A_CHANGE.saved)).toBeOnTheScreen();
  });

  it("keeps what is here when the plan was changed on another device", async () => {
    await show(
      apiWith(renterHousehold(), [savedPlan({ changes: [SOFA, { ...SOFA, id: EATING_ID }] })], {
        [`PUT /plans/${PLAN_ID}`]: () => fail("client", 412),
      }),
    );
    await press(onRow("remove"));
    await press("plan-save");
    expect(screen.getByText(PLAN_A_CHANGE.conflict)).toBeOnTheScreen();
    expect(screen.queryByTestId(onRow("edit"))).not.toBeOnTheScreen();
    expect(screen.getByTestId("plan-save")).toBeEnabled();
  });

  it("says so when it is no longer in Flump", async () => {
    const { onOpenPlans } = await show(apiWith(renterHousehold(), []));
    expect(screen.getByText(PLANS_PHONE.gone)).toBeOnTheScreen();
    await press("plan-gone-back");
    expect(onOpenPlans).toHaveBeenCalledTimes(1);
  });

  it("offline: changes can be tried, and nothing can be saved or used", async () => {
    const api = apiWith(renterHousehold());
    const { ui, queryClient } = withApi(page(PLAN_ID).element, api.client);
    await render(ui);
    await settle();
    await screen.rerender(withApi(page(PLAN_ID, true).element, api.client, queryClient).ui);
    await settle();
    expect(screen.getByText(PLAN_A_CHANGE.offline)).toBeOnTheScreen();
    expect(screen.getByTestId(onRow("use"))).toBeDisabled();
    await addBoiler();
    await press("plan-change-form-submit");
    expect(screen.getByText("Boiler: £3,000 in March 2027")).toBeOnTheScreen();
    expect(screen.getByTestId("plan-save")).toBeDisabled();
  });

  it("puts the result beside the changes where there is room, and under them on a phone", async () => {
    await show(apiWith(renterHousehold()));
    await layOutScreen("plan-editor", 390);
    expect(flow()).not.toBe("row");
    await layOutScreen("plan-editor", 1000);
    expect(flow()).toBe("row");
  });

  it("Hide amounts hides every figure in the words and the labels", async () => {
    await show(apiWith(renterHousehold()), PLAN_ID, hidden);
    await press("plan-comparison-next-2027-02");
    expect(screen.getByText("Sofa: £•••• in February 2027")).toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: "Use in my budget: Sofa: Hidden in February 2027" }),
    ).toBeOnTheScreen();
    expect(everyString().filter((text) => /£\d|900|1,500/.test(text))).toEqual([]);
  });

  it("holds at 200% text on a narrow phone", async () => {
    await expectScreenHoldsAtDoubleText(apiWith(renterHousehold()), page(PLAN_ID).element, {
      narrow: true,
      readyTestID: "plan-comparison",
    });
  });
});

const FROM_SOFA = { planId: PLAN_ID, changeId: SOFA.id };
const added =
  (h: Household): FakeRoute =>
  (body) =>
    savedFrom(h.budgetEntries[0] ?? {}, body, { id: "77777777-7777-4777-8777-777777777761" });

const noted = (change: Partial<PlanChange>, line: PlanChange) =>
  savedPlan({ changes: [Object.assign({}, line, change)] });

describe("Use in my budget", () => {
  it("opens the budget form filled in and unsaved, and saves it with its plan", async () => {
    const h = renterHousehold();
    const api = apiWith(h, [savedPlan()], { "POST /budget-entries": added(h) });
    const { onUnsaved } = await show(api);
    await press(onRow("use"));
    expect(valueOf("plan-use-form-name")).toBe("Sofa");
    expect(valueOf("plan-use-form-amount")).toBe("900");
    expect(ofMethod(api, "POST")).toEqual([]);
    await press("plan-use-form-save");
    expect(ofMethod(api, "POST")).toEqual([
      expect.objectContaining({
        path: "/budget-entries",
        body: expect.objectContaining({
          name: "Sofa",
          category: "expenses",
          amount: 900,
          frequency: "annual",
          oneOff: true,
          isIncome: false,
          startMonth: "2027-02",
          endMonth: "2027-02",
          fromPlan: FROM_SOFA,
        }),
      }),
    ]);
    expect(screen.getByText(PLAN_USE.used)).toBeOnTheScreen();
    expect(screen.queryByTestId(onRow("edit"))).not.toBeOnTheScreen();
    expect(onUnsaved).toHaveBeenLastCalledWith(false);
  });

  it("leaves the months a yearly bill lands in as they are", async () => {
    const h = renterHousehold();
    const id = rowId(h, "Eating out");
    const row = h.budgetEntries.find((entry) => entry.id === id);
    Object.assign(row ?? {}, { frequency: "annual", dueMonths: [3, 9] });
    const yearly = noted({ to: { amount: 480, frequency: "annual" } }, lessEatingOut(h));
    const api = apiWith(h, [yearly], {
      [`PATCH /budget-entries/${id}`]: (body) => savedFrom(row ?? {}, body),
    });
    await show(api);
    await press(onRow("use", EATING_ID));
    await press("plan-use-form-save");
    const [sent] = api.calls.filter(({ method }) => method !== "GET");
    expect(sent?.body).toMatchObject({ frequency: "annual", fromPlan: { planId: PLAN_ID } });
    expect(sent?.body).not.toHaveProperty("dueMonths");
    expect(sent?.body).not.toHaveProperty("oneOff");
  });

  it("edits the person's own line from the month of the change", async () => {
    const h = renterHousehold();
    const id = rowId(h, "Eating out");
    const row = h.budgetEntries.find((entry) => entry.id === id);
    const api = apiWith(h, [savedPlan({ changes: [lessEatingOut(h)] })], {
      [`PATCH /budget-entries/${id}`]: (body) => savedFrom(row ?? {}, body),
    });
    await show(api);
    await press(onRow("use", EATING_ID));
    expect(valueOf("plan-use-form-name")).toBe("Eating out");
    expect(valueOf("plan-use-form-amount")).toBe("90");
    await press("plan-use-form-save");
    const [sent] = api.calls.filter(({ method }) => method !== "GET");
    expect(sent?.body).toMatchObject({
      amountChanges: [{ month: "2027-02", amount: 40 }],
      fromPlan: { planId: PLAN_ID, changeId: EATING_ID },
    });
    expect(screen.getByText(PLAN_USE.used)).toBeOnTheScreen();
  });

  it("says the change has already left the plan, and keeps the form open", async () => {
    await show(
      apiWith(renterHousehold(), [savedPlan()], {
        "POST /budget-entries": () => fail("client", 409, "conflict"),
      }),
    );
    await press(onRow("use"));
    await press("plan-use-form-save");
    expect(screen.getByText(PLANS_PHONE.leftPlan)).toBeOnTheScreen();
    expect(valueOf("plan-use-form-name")).toBe("Sofa");
    expect(screen.queryByText(PLAN_USE.used)).not.toBeOnTheScreen();
  });

  it("asks for the plan to be saved first, for a new change and an edited one", async () => {
    await show(apiWith(renterHousehold(), []), null);
    await addBoiler();
    await press("plan-change-form-submit");
    expect(screen.getByText(PLAN_USE.saveFirst)).toBeOnTheScreen();
    expect(screen.queryByText(PLAN_USE.use)).not.toBeOnTheScreen();
    await cleanup();

    await show(apiWith(renterHousehold()));
    expect(screen.getByText(PLAN_USE.use)).toBeOnTheScreen();
    await press(onRow("edit"));
    await type("plan-change-form-amount", "950");
    await press("plan-change-form-submit");
    expect(screen.getByText(PLAN_USE.saveFirst)).toBeOnTheScreen();
    expect(screen.queryByText(PLAN_USE.use)).not.toBeOnTheScreen();
  });

  it("is never kept to send later: a connection lost with the form open sends and saves nothing", async () => {
    const h = renterHousehold();
    const api = apiWith(h, [savedPlan()], { "POST /budget-entries": added(h) });
    const phone = memoryOutboxDevice();
    const queryClient = testQueryClient();
    const at = (offline: boolean) =>
      withApi(
        <OutboxProvider
          device={phone.device}
          api={api.client}
          queryClient={queryClient}
          offline={offline}
        >
          {page(PLAN_ID, offline).element}
        </OutboxProvider>,
        api.client,
        queryClient,
      ).ui;
    await render(at(false));
    await settle();
    await press(onRow("use"));
    await screen.rerender(at(true));
    await settle();
    expect(screen.getByTestId("plan-use-form-offline")).toBeOnTheScreen();
    expect(screen.getByTestId("plan-use-form-save")).toBeDisabled();
    expect(ofMethod(api, "POST")).toEqual([]);
  });

  it("asks for the earlier change to a line to be used first", async () => {
    const h = renterHousehold();
    const first = lessEatingOut(h);
    const later = { ...first, id: "77777777-7777-4777-8777-777777777752", fromMonth: "2027-06" };
    await show(apiWith(h, [savedPlan({ changes: [first, later] })]));
    expect(screen.getByTestId(onRow("use", first.id))).toBeOnTheScreen();
    expect(screen.queryByTestId(onRow("use", later.id))).not.toBeOnTheScreen();
    expect(screen.getByText(PLAN_USE.earlierFirst)).toBeOnTheScreen();
  });

  it("says the line is gone, with a way to Budget", async () => {
    const h = renterHousehold();
    const gone = noted(
      { line: { entryId: "77777777-7777-4777-8777-777777777799" } },
      lessEatingOut(h),
    );
    const { onOpenBudget } = await show(apiWith(h, [gone]));
    expect(screen.getByText(PLAN_USE.gone)).toBeOnTheScreen();
    expect(screen.queryByTestId(onRow("use", EATING_ID))).not.toBeOnTheScreen();
    await press(onRow("link", EATING_ID));
    expect(onOpenBudget).toHaveBeenCalledTimes(1);
  });

  it("says a line that would never count is for Budget to delete", async () => {
    const h = renterHousehold();
    const stop: PlanChange = {
      id: EATING_ID,
      kind: "stop",
      line: { entryId: rowId(h, "Eating out") },
      lineName: "Eating out",
      fromMonth: "2026-11",
      toMonth: null,
    };
    const starting = {
      ...h,
      budgetEntries: h.budgetEntries.map((row) =>
        row.name === "Eating out" ? { ...row, startMonth: "2026-11" } : row,
      ),
    };
    await show(apiWith(starting, [savedPlan({ changes: [stop] })]));
    expect(screen.getByText(PLAN_USE.remove)).toBeOnTheScreen();
    expect(screen.getByRole("link", { name: PLAN_A_CHANGE.goToBudget })).toBeOnTheScreen();
  });

  it("says a bill paid in set months needs a new line to count every month", async () => {
    const h = renterHousehold();
    const eating = h.budgetEntries.find((row) => row.name === "Eating out");
    Object.assign(eating ?? {}, { frequency: "annual", dueMonths: [3] });
    const monthly = noted({ to: { amount: 40, frequency: "monthly" } }, lessEatingOut(h));
    await show(apiWith(h, [monthly]));
    expect(screen.getByText(PLAN_USE.newTiming)).toBeOnTheScreen();
    expect(screen.queryByTestId(onRow("use", EATING_ID))).not.toBeOnTheScreen();
  });

  it("says when a line does not run in those months", async () => {
    const h = renterHousehold();
    const ending = {
      ...h,
      budgetEntries: h.budgetEntries.map((row) =>
        row.name === "Eating out" ? { ...row, endMonth: "2027-01" } : row,
      ),
    };
    await show(apiWith(ending, [savedPlan({ changes: [lessEatingOut(h)] })]));
    expect(screen.getByText(PLAN_USE.outside)).toBeOnTheScreen();
    expect(screen.queryByTestId(onRow("use", EATING_ID))).not.toBeOnTheScreen();
  });

  it.each([
    ["take_home", "Salary after tax", "onOpenIncome"],
    ["housing", "Rent", "onOpenBudget"],
    ["savings", "Easy access savings", "onOpenAccount"],
    ["debt", "Credit card payment", "onOpenAccount"],
  ] as const)("sends a linked line to where it is kept: %s", async (link, name, place) => {
    const h = renterHousehold();
    const account = h.idOf(link === "debt" ? "Credit card" : "Easy access savings");
    const linked = {
      ...h,
      budgetEntries: h.budgetEntries.map((row) =>
        row.name === name
          ? {
              ...row,
              amount: 0,
              linkKind: link,
              linkAccountId: place === "onOpenAccount" ? account : null,
            }
          : row,
      ),
    };
    const line =
      link === "take_home" || link === "housing" ? { link } : { entryId: rowId(h, name) };
    const links = await show(
      apiWith(linked, [
        savedPlan({ changes: [Object.assign({}, lessEatingOut(h), { line, lineName: name })] }),
      ]),
    );
    expect(screen.getByText(PLAN_USE.elsewhere[link])).toBeOnTheScreen();
    expect(screen.getByText(PLAN_RESULT.linkedBasis)).toBeOnTheScreen();
    expect(screen.queryByTestId(onRow("use", EATING_ID))).not.toBeOnTheScreen();
    await user().press(screen.getByRole("link", { name: PLAN_USE.goTo[link] }));
    expect(links[place]).toHaveBeenCalledTimes(1);
    if (place === "onOpenAccount") {
      expect(links[place]).toHaveBeenCalledWith(account);
    }
  });

  it("fills in the budget form in the app's own words, and never says Apply", async () => {
    const h = renterHousehold();
    await show(apiWith(h));
    await press(onRow("use"));
    expect(screen.getByTestId("plan-use-form")).toBeOnTheScreen();
    expect(everyString().join(" ")).not.toMatch(/\bapply\b/i);
  });
});

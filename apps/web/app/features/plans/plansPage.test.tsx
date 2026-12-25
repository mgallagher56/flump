import type { PlanDto } from "@flump/api-contract";
import { SavePlanRequest } from "@flump/api-contract";
import { LATE_PART } from "@flump/copy/latePart";
import { NEXT_YEARS } from "@flump/copy/nextFewYears";
import { TRY_PLUS_NOTE } from "@flump/copy/plan";
import { PLAN_A_CHANGE, PLAN_FORM, PLAN_RESULT, PLAN_USE } from "@flump/copy/planAChange";
import { PLAN_NEW_PAY } from "@flump/copy/planAChangeForms";
import { THINGS_TO_TRY, TRY_NAME } from "@flump/copy/thingsToTry";
import type { PlanChange } from "@flump/finance-engine/plans";
import { ToastProvider } from "@repo/ui";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { createRoutesStub, data, useLocation } from "react-router";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { LEAVE_STEPS_COPY } from "~/features/budget/components/LeaveBudgetStepsDialog/LeaveBudgetStepsDialog";

const formFile = vi.hoisted(() => ({
  fetch: vi.fn<() => Promise<PlanForm>>(),
  fetched: vi.fn<() => PlanForm | null>(),
}));
vi.mock("./components/PlanChangeForm/planFormFile", () => ({
  fetchPlanForm: formFile.fetch,
  fetchedPlanForm: formFile.fetched,
}));
vi.mock("react-router", async () => await vi.importActual("react-router"));
interface Sent {
  intent: string | undefined;
  id: string | undefined;
  version: string | undefined;
  key: string | undefined;
  payload: SavePlanRequest | null;
}
const server = vi.hoisted(() => ({
  plans: vi.fn<() => Array<{ id: string }>>(),
  rows: vi.fn<() => object>(),
  act: vi.fn<(sent: Sent) => object>(),
  hasPlus: vi.fn<() => boolean>(),
  nextYears: vi.fn<() => object>(),
}));
vi.mock("./plans.server", () => ({
  loadPlanList: async () => ({
    plans: server.plans(),
    rows: server.rows(),
    nextYears: server.nextYears(),
    goalsFailed: false,
    hasPlus: server.hasPlus(),
  }),
  loadPlan: async ({ params, request }: LoaderFunctionArgs) => {
    const plans = server.plans();
    return {
      plan: plans.find(({ id }) => id === params.plan) ?? null,
      planCount: plans.length,
      tryOption: new URL(request.url).searchParams.get("try"),
      hasPlus: server.hasPlus(),
      rows: server.rows(),
    };
  },
  plansAction: async ({ request }: ActionFunctionArgs) => {
    const form = await request.formData();
    const read = (key: string) => form.get(key)?.toString();
    return server.act({
      intent: read("intent"),
      id: read("id"),
      version: read("version"),
      key: read("key"),
      payload: SavePlanRequest.nullable().parse(JSON.parse(read("payload") ?? "null")),
    });
  },
}));

import PlanRoute, {
  action as planAction,
  loader as planLoader,
  shouldRevalidate as planShouldRevalidate,
} from "~/routes/app.plan-a-change.$plan";
import PlansRoute, {
  action as listAction,
  loader as listLoader,
  shouldRevalidate as listShouldRevalidate,
} from "~/routes/app.plan-a-change._index";
import { CONFLICT_MESSAGE } from "~/services/conflict";
import { planForm } from "./components/PlanChangeForm/planForm";
import type { PlanForm } from "./components/PlanChangeForm/planFormFile";
import { PlanEditor } from "./components/PlanEditor/PlanEditor";
import {
  BUDGET_ROWS,
  CAR,
  CAR_CHANGE,
  CAR_PLAN,
  EMPTY_ROWS,
  GYM,
  NEXT_YEARS_FACTS,
  PAY,
  PAY_PLAN,
  PAY_STOP,
  PAY_STOPS,
  PLAN_ID,
  PLAN_ROWS,
  RENT_CHANGE,
  RENT_UP,
  VERSION,
} from "./plans.fixtures";

const LATER = "2027-01-15T09:00:00.000Z";
let plans: Array<PlanDto>;
const answers = (sent: Sent): { success: true; plan?: PlanDto } => {
  if (sent.intent === "delete-plan") {
    plans = plans.filter(({ id }) => id !== sent.id);
    return { success: true };
  }
  const { name, changes } = SavePlanRequest.parse(sent.payload);
  const id = sent.id ?? "00000000-0000-4000-8000-000000000999";
  const plan: PlanDto = { ...CAR_PLAN, id, name, changes, updatedAt: LATER };
  plans = [plan, ...plans.filter((other) => other.id !== id)];
  return { success: true, plan };
};
const refused = (body: object, status: number) => data({ success: false, ...body }, { status });

beforeEach(() => {
  formFile.fetch.mockReset().mockResolvedValue(planForm);
  formFile.fetched.mockReset().mockReturnValue(null);
  plans = [CAR_PLAN, PAY_PLAN];
  server.plans.mockImplementation(() => plans);
  server.rows.mockReturnValue(PLAN_ROWS);
  server.hasPlus.mockReturnValue(true);
  server.nextYears.mockReturnValue(NEXT_YEARS_FACTS);
  server.act.mockReset();
  server.act.mockImplementation(answers);
});

const Budget = () => <p>Budget page {useLocation().search}</p>;
const Nothing = () => null;
const open = async (path: string, heading: string) => {
  const Stub = createRoutesStub([
    {
      path: "/app/plan-a-change",
      Component: PlansRoute,
      loader: listLoader,
      action: listAction,
      shouldRevalidate: listShouldRevalidate,
      HydrateFallback: Nothing,
    },
    {
      path: "/app/plan-a-change/:plan",
      Component: PlanRoute,
      loader: planLoader,
      action: planAction,
      shouldRevalidate: planShouldRevalidate,
      HydrateFallback: Nothing,
    },
    { path: "/app/budget", Component: Budget },
  ]);
  render(
    <ToastProvider>
      <Stub initialEntries={[path]} />
    </ToastProvider>,
  );
  await screen.findByRole("heading", { level: 1, name: heading });
  return userEvent.setup();
};
const PROFILE = {
  employmentType: "employed" as const,
  isSalarySacrifice: false,
  taxRegion: "ENGLAND" as const,
  studentLoanPlans: [],
  pensionPercent: 0,
};
const SavedPayChanges = () => {
  const [annualSalary, setSalary] = useState(36_000);
  return (
    <>
      <button type="button" onClick={() => setSalary(45_000)}>
        Pay rise elsewhere
      </button>
      <PlanEditor
        plan={null}
        planCount={0}
        hasPlus
        tryOption={null}
        rows={{ ...PLAN_ROWS, userProfile: { ...PROFILE, annualSalary } }}
      />
    </>
  );
};
const openNew = () => open("/app/plan-a-change/new", "New plan");
const openCar = () => open(`/app/plan-a-change/${PLAN_ID}`, "New car");
const press = (name: string) => screen.getByRole("button", { name });
type User = ReturnType<typeof userEvent.setup>;

const typeStop = async (user: User) => {
  await user.click(await screen.findByTestId("plan-starter-stopLine"));
  await user.selectOptions(await screen.findByRole("combobox", { name: /Which line/ }), "Gym");
  await user.selectOptions(screen.getByRole("combobox", { name: /^From/ }), "2027-02");
};
const nameIt = async (user: User, name: string) => {
  await user.click(press("Save plan"));
  const dialog = await screen.findByRole("dialog", { name: "Save plan" });
  const box = within(dialog).getByRole<HTMLInputElement>("textbox", { name: "Plan name" });
  if (box.value === "") {
    await user.type(box, name);
  }
  await user.click(within(dialog).getByRole("button", { name: "Save plan" }));
};
const saveIt = async (user: User, name: string) => {
  await typeStop(user);
  await user.click(press("Add to plan"));
  await nameIt(user, name);
};

const openTry = (option: string) => open(`/app/plan-a-change/new?try=${option}`, "New plan");

describe("a new plan opened from things you could try", () => {
  it("opens the one form empty, and says what the finished form does", async () => {
    const user = await openTry("newAmount");
    const form = within(await screen.findByTestId("plan-change-form"));
    expect(form.getByRole("heading", { name: TRY_NAME.newAmount })).toBeDefined();
    const line = form.getByRole<HTMLSelectElement>("combobox", { name: THINGS_TO_TRY.cost });
    expect(line.value).toBe("");
    expect([...line.options].map(({ text }) => text)).toEqual(["Choose a line", "Gym"]);
    await user.selectOptions(line, "Gym");
    await user.type(form.getByRole("textbox", { name: PLAN_FORM.newAmount }), "20");
    expect(screen.getByTestId("plan-try-result").textContent).toBe("");
    await user.selectOptions(form.getByRole("combobox", { name: /^From/ }), "2027-03");
    // 300 left over x 12 = 3,600. 30 less for the 10 months from March = 300 more.
    expect(screen.getByTestId("plan-try-result").textContent).toBe(
      "IllustrationWith this change, £3,900 is left over in the next 12 months. That is £300 more than your figures.",
    );
    expect(server.act).not.toHaveBeenCalled();
    await user.click(press("Add to plan"));
    expect(screen.queryByTestId("plan-try-result")).toBeNull();
    expect(screen.getByText(/£20 a month from March 2027/)).toBeDefined();
  });

  it("can be tried again when the form could not be fetched", async () => {
    formFile.fetch.mockRejectedValue(new Error("offline"));
    formFile.fetched.mockReturnValue(null);
    const user = await openTry("newAmount");
    expect(await screen.findByText(LATE_PART.openFailed)).toBeDefined();
    formFile.fetch.mockResolvedValue(planForm);
    await user.click(press(LATE_PART.tryAgain));
    expect(await screen.findByRole("heading", { name: TRY_NAME.newAmount })).toBeDefined();
    expect(screen.queryByText(LATE_PART.openFailed)).toBeNull();
  });

  it("does not offer to reopen a change that was removed after its form failed", async () => {
    formFile.fetch.mockRejectedValue(new Error("offline"));
    const user = await open(`/app/plan-a-change/${CAR_PLAN.id}`, CAR_PLAN.name);
    const [edit] = screen.getAllByRole("button", { name: /^Edit / });
    const [remove] = screen.getAllByRole("button", { name: /^Remove / });
    await user.click(edit ?? document.body);
    expect(await screen.findByText(LATE_PART.openFailed)).toBeDefined();
    await user.click(remove ?? document.body);
    expect(screen.queryByText(LATE_PART.openFailed)).toBeNull();
  });

  it("says plainly that no line fits, with nothing to add", async () => {
    await openTry("moveOneOff");
    expect(await screen.findByText(THINGS_TO_TRY.noLine)).toBeDefined();
    expect(screen.queryByRole("button", { name: "Add to plan" })).toBeNull();
    expect(press("Cancel")).toBeDefined();
  });

  it("shows the one Flump Plus note without Plus, beside every other change", async () => {
    server.hasPlus.mockReturnValue(false);
    await openTry("pause");
    expect(screen.getByTestId("plus-prompt").textContent).toContain(TRY_PLUS_NOTE);
    expect(screen.queryByTestId("plan-change-form")).toBeNull();
    expect(screen.getByTestId("plan-starter-stopLine")).toBeDefined();
  });

  it("shows no Flump Plus note on a plain new plan", async () => {
    server.hasPlus.mockReturnValue(false);
    await openNew();
    expect(screen.queryByTestId("plus-prompt")).toBeNull();
  });
});

describe("a new plan", () => {
  it("offers Going self-employed in the UK only", async () => {
    await openNew();
    expect(screen.getByTestId("plan-starter-selfEmployed")).toBeDefined();
    cleanup();
    server.rows.mockReturnValue({ ...PLAN_ROWS, userProfile: { ...PROFILE, country: "IE" } });
    await openNew();
    expect(screen.getByTestId("plan-starter-bigCost")).toBeDefined();
    expect(screen.queryByTestId("plan-starter-selfEmployed")).toBeNull();
  });

  it("works new pay out again when the saved pay changes while the form is open", async () => {
    const Stub = createRoutesStub([{ path: "/", Component: SavedPayChanges }]);
    render(
      <ToastProvider>
        <Stub />
      </ToastProvider>,
    );
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: /New hours or a new job/ }));
    const form = within(await screen.findByTestId("plan-change-form"));
    await user.selectOptions(form.getByRole("combobox", { name: PLAN_FORM.payLine }), PAY);
    await user.click(form.getByRole("radio", { name: PLAN_NEW_PAY.hours }));
    await user.type(form.getByRole("textbox", { name: PLAN_NEW_PAY.hoursNow }), "40");
    await user.type(form.getByRole("textbox", { name: PLAN_NEW_PAY.hoursNew }), "32");
    await user.selectOptions(form.getByRole("combobox", { name: /^From/ }), "2027-03");
    await user.click(screen.getByRole("button", { name: "Pay rise elsewhere" }));
    await user.click(form.getByRole("button", { name: PLAN_FORM.add }));
    // 45,000 x 32 / 40 = 36,000; less 23,430 x 28% = 6,560.40, a twelfth is 2,453.30.
    expect(screen.getByText(/£2,453 a month from March 2027/)).toBeDefined();
  });

  it("shows the result as the person types, before anything is added or saved", async () => {
    const user = await openNew();
    expect(screen.getByText(PLAN_A_CHANGE.noChanges)).toBeDefined();
    expect(screen.queryByTestId("plan-result")).toBeNull();
    await typeStop(user);
    // 11 months from February without 50 for the gym.
    expect(screen.getByTestId("plan-with-plan").textContent).toContain("£550 more than");
    expect(server.act).not.toHaveBeenCalled();
  });

  it("asks for a name, saves once and opens as a saved plan", async () => {
    const user = await openNew();
    await saveIt(user, " Less gym ");
    await screen.findByRole("heading", { level: 1, name: "Less gym" });
    expect(await screen.findByText(PLAN_A_CHANGE.saved)).toBeDefined();
    expect(server.act).toHaveBeenCalledTimes(1);
    expect(server.act.mock.lastCall?.[0]).toMatchObject({
      intent: "create-plan",
      key: expect.any(String),
      payload: { name: "Less gym", changes: [{ kind: "stop", lineName: "Gym" }] },
    });
    expect(screen.getByRole("link", { name: "Use in my budget: Gym" })).toBeDefined();
  });

  it("says the free limit by the Save button only once it is pressed, and keeps everything", async () => {
    server.act.mockImplementation(() => refused({ atLimit: true }, 403));
    const user = await openNew();
    const line = PLAN_A_CHANGE.atLimit(2);
    await typeStop(user);
    await user.click(press("Add to plan"));
    expect(screen.queryByText(line)).toBeNull();
    await nameIt(user, "Less gym");
    const said = await screen.findByText(line);
    expect(screen.getByTestId("plan-save").parentElement?.contains(said)).toBe(true);
    expect(screen.getByTestId("plan-result").contains(said)).toBe(false);
    expect(screen.getByText(/Gym: stops from February 2027/)).toBeDefined();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    const first = server.act.mock.lastCall?.[0];
    await nameIt(user, "never typed");
    await waitFor(() => expect(server.act).toHaveBeenCalledTimes(2));
    expect(server.act.mock.lastCall?.[0].payload).toMatchObject({ name: "Less gym" });
    expect(server.act.mock.lastCall?.[0].key).toBe(first?.key);
  });

  it("asks before leaving, and can save on the way out", async () => {
    const user = await openNew();
    await typeStop(user);
    await user.click(screen.getByRole("link", { name: PLAN_A_CHANGE.back }));
    const dialog = await screen.findByRole("dialog", { name: LEAVE_STEPS_COPY.title });
    await user.click(within(dialog).getByRole("button", { name: LEAVE_STEPS_COPY.save }));
    const naming = await screen.findByRole("dialog", { name: "Save plan" });
    await user.type(within(naming).getByRole("textbox", { name: "Plan name" }), "Less gym");
    await user.click(within(naming).getByRole("button", { name: "Save plan" }));
    await screen.findByRole("heading", { level: 1, name: PLAN_A_CHANGE.title });
    expect(screen.getByRole("link", { name: "Less gym" })).toBeDefined();
  });

  it("stays, or leaves without saving, as asked", async () => {
    const user = await openNew();
    await user.click(await screen.findByTestId("plan-starter-addLine"));
    await user.type(await screen.findByRole("textbox", { name: /^Name/ }), "Bus");
    await user.click(screen.getByRole("link", { name: PLAN_A_CHANGE.back }));
    await user.click(await screen.findByRole("button", { name: LEAVE_STEPS_COPY.save }));
    expect(await screen.findByText(LEAVE_STEPS_COPY.failed)).toBeDefined();
    await user.click(press(LEAVE_STEPS_COPY.stay));
    expect(screen.getByRole<HTMLInputElement>("textbox", { name: /^Name/ }).value).toBe("Bus");
    await user.click(screen.getByRole("link", { name: PLAN_A_CHANGE.back }));
    await user.click(await screen.findByRole("button", { name: LEAVE_STEPS_COPY.discard }));
    await screen.findByRole("heading", { level: 1, name: PLAN_A_CHANGE.title });
    expect(server.act).not.toHaveBeenCalled();
  });

  it("leaves without asking when nothing was typed", async () => {
    const user = await openNew();
    await user.click(await screen.findByTestId("plan-starter-bigCost"));
    await user.click(screen.getByRole("link", { name: PLAN_A_CHANGE.back }));
    await screen.findByRole("heading", { level: 1, name: PLAN_A_CHANGE.title });
  });

  it("sends a person with no budget to Budget first", async () => {
    server.rows.mockReturnValue(EMPTY_ROWS);
    await openNew();
    expect(screen.getByText(PLAN_A_CHANGE.noBudget)).toBeDefined();
    expect(screen.getByRole("link", { name: PLAN_A_CHANGE.goToBudget }).getAttribute("href")).toBe(
      "/app/budget",
    );
    expect(screen.queryByTestId("plan-starter-bigCost")).toBeNull();
  });
});

describe("a saved plan", () => {
  it("gives the figures and each side of them a name of their own", async () => {
    await openCar();
    expect(screen.getAllByRole("region", { name: PLAN_RESULT.bothSides })).toHaveLength(1);
    expect(screen.getAllByRole("region", { name: PLAN_RESULT.withPlan })).toHaveLength(1);
  });

  it("edits a change in place, keeping its id, and saves as the version it read", async () => {
    const user = await openCar();
    await user.click(press("Edit Rent"));
    const amount = await screen.findByRole("textbox", { name: /New amount/ });
    await user.clear(amount);
    await user.type(amount, "2000");
    expect(screen.getByText(/Rent: £1,950 a month from June 2027/)).toBeDefined();
    await user.click(press("Update"));
    expect(screen.getByText(/Rent: £2,000 a month from June 2027/)).toBeDefined();
    expect(screen.queryByRole("link", { name: "Use in my budget: Rent" })).toBeNull();
    await user.click(press("Use in my budget: Rent"));
    expect(screen.getByText(PLAN_USE.saveFirst)).toBeDefined();
    await user.click(press("Save plan"));
    await screen.findByText(PLAN_A_CHANGE.saved);
    expect(server.act.mock.lastCall?.[0]).toMatchObject({
      intent: "save-plan",
      id: PLAN_ID,
      version: VERSION,
      payload: {
        name: "New car",
        changes: [CAR_CHANGE, { ...RENT_CHANGE, to: { amount: 2000, frequency: "monthly" } }],
      },
    });
    expect(screen.getByRole("link", { name: "Use in my budget: Rent" })).toBeDefined();
  });

  it("asks for the earlier change to a line to be used first", async () => {
    const later: PlanChange = {
      id: "00000000-0000-4000-8000-000000000041",
      kind: "stop",
      line: RENT_CHANGE.line,
      lineName: "Rent",
      fromMonth: "2027-09",
      toMonth: null,
    };
    plans = [{ ...CAR_PLAN, changes: [RENT_CHANGE, later] }, PAY_PLAN];
    const user = await openCar();
    expect(screen.getAllByRole("link", { name: "Use in my budget: Rent" })).toHaveLength(1);
    await user.click(press("Use in my budget: Rent"));
    expect(screen.getByText(PLAN_USE.earlierFirst)).toBeDefined();
  });

  it("keeps what was typed when the plan was changed elsewhere, then saves over the latest", async () => {
    server.act.mockImplementationOnce(() => {
      plans = [{ ...CAR_PLAN, updatedAt: LATER }, PAY_PLAN];
      return refused({ error: CONFLICT_MESSAGE, conflict: true }, 412);
    });
    const user = await openCar();
    await user.click(press("Remove Car"));
    await user.click(press("Save plan"));
    await screen.findByText(PLAN_A_CHANGE.conflict);
    expect(screen.queryByText(/^Car: /)).toBeNull();
    await user.click(press("Save plan"));
    await screen.findByText(PLAN_A_CHANGE.saved);
    expect(server.act.mock.lastCall?.[0]).toMatchObject({
      version: LATER,
      payload: { changes: [RENT_CHANGE] },
    });
  });

  it("says a saved plan needs a change once the last one is removed, and asks before leaving", async () => {
    const user = await openCar();
    await user.click(press("Remove Car"));
    await user.click(press("Remove Rent"));
    expect(screen.getByText(PLAN_A_CHANGE.needsChange)).toBeDefined();
    await user.click(screen.getByRole("link", { name: PLAN_A_CHANGE.back }));
    expect(await screen.findByRole("dialog", { name: LEAVE_STEPS_COPY.title })).toBeDefined();
  });

  it("opens Budget with the ids of the plan and the change, and no figure", async () => {
    const user = await openCar();
    await user.click(screen.getByRole("link", { name: "Use in my budget: Car" }));
    expect(await screen.findByText(`Budget page ?plan=${PLAN_ID}&change=${CAR}`)).toBeDefined();
    expect(server.act).not.toHaveBeenCalled();
  });

  it("says when a line has gone or does not run then, and offers neither to Budget", async () => {
    plans = [
      {
        ...CAR_PLAN,
        changes: [
          { ...RENT_CHANGE, line: { entryId: PAY_PLAN.id } },
          { ...PAY_STOP, line: { entryId: GYM }, lineName: "Gym", fromMonth: "2027-06" },
        ],
      },
    ];
    server.rows.mockReturnValue({
      ...PLAN_ROWS,
      budgetEntries: BUDGET_ROWS.map((row) =>
        row.id === GYM ? { ...row, endMonth: "2027-02" } : row,
      ),
    });
    await openCar();
    expect(
      within(screen.getByTestId(`plan-change-${RENT_UP}`)).getByText(PLAN_USE.gone),
    ).toBeDefined();
    expect(
      within(screen.getByTestId(`plan-change-${PAY_STOPS}`)).getByText(PLAN_USE.outside),
    ).toBeDefined();
    expect(screen.queryByRole("link", { name: /^Use in my budget/ })).toBeNull();
  });

  it("holds 20 changes and then offers no more", async () => {
    plans = [
      {
        ...CAR_PLAN,
        changes: Array.from({ length: 20 }, (_, n) => ({
          ...CAR_CHANGE,
          id: `00000000-0000-4000-8000-0000000002${String(n).padStart(2, "0")}`,
        })),
      },
    ];
    await openCar();
    expect(screen.getByText(PLAN_A_CHANGE.full)).toBeDefined();
    expect(screen.queryByRole("button", { name: PLAN_A_CHANGE.addAnother })).toBeNull();
  });
});

const openList = () => open("/app/plan-a-change", PLAN_A_CHANGE.title);
const choose = async (user: User, name: string, item: string) => {
  await user.click(press(`Actions for ${name}`));
  await user.click(await screen.findByRole("menuitem", { name: item }));
};

describe("the list of plans", () => {
  it("shows each plan with its changes in a line each, and the guidance beside the figures", async () => {
    await openList();
    const car = within(screen.getByTestId(`plan-${PLAN_ID}`));
    expect(car.getByRole("link", { name: "New car" }).getAttribute("href")).toBe(
      `/app/plan-a-change/${PLAN_ID}`,
    );
    expect(car.getByText("Car: £4,000 in April 2027")).toBeDefined();
    expect(car.getByText("Rent: £1,950 a month from June 2027")).toBeDefined();
    expect(car.getByText(/^Last edited 10 Jan/)).toBeDefined();
    expect(screen.getByRole("note", { name: "Guidance, not advice" })).toBeDefined();
    expect(screen.getByText(PLAN_A_CHANGE.unchanged)).toBeDefined();
  });

  it("ends with the dates ahead, and shows no guidance line when a person sees neither", async () => {
    await openList();
    expect(screen.getByRole("heading", { name: NEXT_YEARS.title })).toBeDefined();
    expect(screen.getByText("New kitchen could be reached.")).toBeDefined();
    cleanup();
    server.hasPlus.mockReturnValue(false);
    plans = [];
    await openList();
    expect(screen.getByRole("link", { name: NEXT_YEARS.plusLink })).toBeDefined();
    expect(screen.queryByText("New kitchen could be reached.")).toBeNull();
    expect(screen.queryByRole("note", { name: "Guidance, not advice" })).toBeNull();
  });

  it("renames, copies and deletes from the plan's menu", async () => {
    const user = await openList();
    await choose(user, "New car", "Rename");
    const box = await screen.findByRole("textbox", { name: "Plan name" });
    await user.clear(box);
    await user.type(box, "Van");
    await user.click(press("Rename"));
    await screen.findByRole("link", { name: "Van" });
    expect(server.act.mock.lastCall?.[0]).toMatchObject({
      intent: "save-plan",
      version: VERSION,
      payload: { name: "Van", changes: CAR_PLAN.changes },
    });

    await choose(user, "Van", "Copy");
    await screen.findByRole("link", { name: "Copy of Van" });
    const copy = server.act.mock.lastCall?.[0].payload;
    expect(copy?.changes.map(({ id }) => id)).not.toContain(CAR);

    await choose(user, "Copy of Van", "Delete plan");
    const dialog = await screen.findByRole("alertdialog", { name: "Delete Copy of Van?" });
    expect(within(dialog).getByText(PLAN_A_CHANGE.deleteDetail)).toBeDefined();
    await waitFor(() => {
      fireEvent.click(within(dialog).getByRole("button", { name: "Delete plan" }));
      expect(server.act.mock.lastCall?.[0].intent).toBe("delete-plan");
    });
    await waitFor(() => expect(screen.queryByRole("link", { name: "Copy of Van" })).toBeNull());
    expect(await screen.findByText(PLAN_A_CHANGE.deleted)).toBeDefined();
  });

  it("keeps a typed name when a rename fails, and shows that failure nowhere else", async () => {
    server.act.mockImplementation(() => refused({ error: "Try again." }, 500));
    const user = await openList();
    await choose(user, "New car", "Rename");
    const box = await screen.findByRole<HTMLInputElement>("textbox", { name: "Plan name" });
    await user.clear(box);
    await user.type(box, "Van");
    await user.click(press("Rename"));
    expect(await screen.findByText("Try again.")).toBeDefined();
    expect(box.value).toBe("Van");
    await user.click(press("Cancel"));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await choose(user, "New car", "Delete plan");
    await screen.findByRole("alertdialog", { name: "Delete New car?" });
    expect(screen.queryByText("Try again.")).toBeNull();
  });

  it("sends the same copy again after a failure, so one press makes one plan", async () => {
    server.act.mockImplementationOnce(() => refused({ error: "Try again." }, 500));
    const user = await openList();
    await choose(user, "New car", "Copy");
    await screen.findByText("Try again.");
    await choose(user, "New car", "Copy");
    await screen.findByRole("link", { name: "Copy of New car" });
    const [first, second] = server.act.mock.calls.map(([sent]) => sent);
    expect(second).toEqual(first);
  });

  it("says the free limit only after a copy is asked for", async () => {
    server.act.mockImplementation(() => refused({ atLimit: true }, 403));
    const user = await openList();
    expect(screen.queryByText(PLAN_A_CHANGE.atLimit(2))).toBeNull();
    await choose(user, "New car", "Copy");
    expect(await screen.findByText(PLAN_A_CHANGE.atLimit(2))).toBeDefined();
  });

  it("offers only Delete for a plan whose changes have all been used", async () => {
    plans = [{ ...CAR_PLAN, changes: [] }];
    const user = await openList();
    await user.click(press("Actions for New car"));
    expect((await screen.findAllByRole("menuitem")).map((item) => item.textContent)).toEqual([
      "Delete plan",
    ]);
  });

  it("invites a first plan, or a budget where there is none", async () => {
    plans = [];
    await openList();
    expect(screen.getByText(PLAN_A_CHANGE.noPlans)).toBeDefined();
    expect(screen.getByRole("link", { name: "New plan" }).getAttribute("href")).toBe(
      "/app/plan-a-change/new",
    );
  });

  it("links to Budget when there is no budget", async () => {
    plans = [];
    server.rows.mockReturnValue(EMPTY_ROWS);
    await openList();
    expect(screen.getByText(PLAN_A_CHANGE.noBudget)).toBeDefined();
    expect(screen.queryByText(PLAN_A_CHANGE.noPlans)).toBeNull();
  });
});

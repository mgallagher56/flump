import { SECTION_OPEN_STORAGE_KEY } from "@repo/ui";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { createRoutesStub, data, useRevalidator } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { CONFLICT_MESSAGE, revalidateOnConflict } from "~/services/conflict";
import RetirementRoute from "./app.retirement";

vi.unmock("react-router");
vi.mock("~/services/backend-client.server", () => ({
  backendFetch: vi.fn(),
  loadWorkspaceSnapshot: vi.fn(),
}));
vi.mock("~/services/route-error.server", () => ({
  actionErrorResponse: vi.fn(),
  throwRouteError: vi.fn(),
}));
vi.mock("~/utils/auth.server", () => ({ getAuthSession: vi.fn(), requireAccessToken: vi.fn() }));

const PLAN = {
  id: "plan-1",
  retirementAge: 62,
  planToAge: 90,
  target: { kind: "typed", yearlyAmount: 30_000 },
  housingOverride: null,
  statePensionAge: 67,
  statePensionAnnualForecastGbp: 11_000,
  statePensionQualifyingYears: 30,
  growthRates: { lower: 0.02, middle: 0.05, higher: 0.08 },
  inflationRate: 0.02,
  cashSavingsNominalRate: null,
  realRentGrowthRate: 0,
  excludedAccountIds: [],
  createdAt: "2026-11-01T09:00:00.000Z",
  updatedAt: "2026-11-16T10:00:00.000Z",
};
const LAST = "2026-11-18T10:00:00.000Z";
const NEXT = "2026-11-17T10:00:00.000Z";

const YEARS = "sp-years-input";
const box = (id: string) => {
  const input = document.getElementById(id);
  if (!(input instanceof HTMLInputElement)) {
    throw new Error(`no box ${id}`);
  }
  return input;
};
const typeIn = (id: string, value: string) => fireEvent.change(box(id), { target: { value } });
const save = () => fireEvent.click(screen.getByRole("button", { name: "Save plan" }));

const Page = () => {
  const { revalidate } = useRevalidator();
  return (
    <>
      <button type="button" onClick={() => void revalidate()}>
        Read again
      </button>
      <RetirementRoute />
    </>
  );
};
const Nothing = () => null;

const openPage = async () => {
  let plan = PLAN;
  const sent: Array<{ version: unknown; payload: unknown }> = [];
  let answer: (() => void) | null = null;
  let elsewhere: Partial<typeof PLAN> | null = null;
  const Stub = createRoutesStub([
    {
      path: "/",
      Component: Page,
      HydrateFallback: Nothing,
      shouldRevalidate: revalidateOnConflict,
      loader: () => ({
        userProfile: { birthYear: 1970, housingStatus: "own_outright" },
        accounts: [{ id: "pen", name: "Pension", type: "Pension", balance: 200_000 }],
        accountDetails: [],
        budgetEntries: [],
        retirementPlan: plan,
        etag: `"${plan.updatedAt}"`,
        householdRetirement: null,
      }),
      action: async ({ request }) => {
        const form = await request.formData();
        const payload: Partial<typeof PLAN> = JSON.parse(String(form.get("payload")));
        sent.push({ version: form.get("version"), payload });
        await new Promise<void>((resolve) => {
          answer = resolve;
        });
        if (elsewhere) {
          plan = { ...plan, ...elsewhere, updatedAt: NEXT };
          elsewhere = null;
          return data({ success: false, error: CONFLICT_MESSAGE }, { status: 412 });
        }
        plan = { ...plan, ...payload, updatedAt: NEXT };
        return { ok: true, plan };
      },
    },
  ]);
  render(<Stub initialEntries={["/"]} />);
  const details = await screen.findByRole("button", { name: "Your plan details" });
  if (details.getAttribute("aria-expanded") === "false") {
    fireEvent.click(details);
  }
  await vi.waitFor(() => expect(box(YEARS).value).toBe("30"));
  return {
    sent,
    changeElsewhere: (change: Partial<typeof PLAN>) => {
      elsewhere = change;
    },
    readAgainWith: async (change: Partial<typeof PLAN>) => {
      plan = { ...plan, updatedAt: NEXT, ...change };
      fireEvent.click(screen.getByRole("button", { name: "Read again" }));
      await vi.waitFor(() => expect(box("sp-forecast-input").value).toContain("9"));
    },
    finishSave: async () => {
      await vi.waitFor(() => expect(answer).not.toBeNull());
      await act(async () => {
        answer?.();
        answer = null;
      });
      await screen.findByRole("button", { name: "Save plan" });
    },
  };
};

beforeEach(() => {
  window.localStorage.removeItem(SECTION_OPEN_STORAGE_KEY);
});

describe("typing in the Retirement form around a save", () => {
  it("keeps what was typed while the save was on its way, with the cursor, and no saved line", async () => {
    const page = await openPage();
    typeIn(YEARS, "31");
    save();
    typeIn(YEARS, "32");
    box(YEARS).focus();
    await page.finishSave();
    expect(box(YEARS).value).toBe("32");
    expect(document.activeElement).toBe(box(YEARS));
    expect(screen.queryByText("Retirement plan saved.")).toBeNull();
    save();
    await page.finishSave();
    expect(page.sent[1]).toMatchObject({
      version: NEXT,
      payload: { statePensionQualifyingYears: 32 },
    });
    expect(screen.getByText("Retirement plan saved.")).toBeTruthy();
  });

  it("keeps what was typed when the plan was changed elsewhere, and the next save goes through", async () => {
    const page = await openPage();
    typeIn(YEARS, "31");
    page.changeElsewhere({ statePensionQualifyingYears: 20, statePensionAnnualForecastGbp: 9000 });
    save();
    await page.finishSave();
    expect(screen.getByText(CONFLICT_MESSAGE)).toBeTruthy();
    expect(box(YEARS).value).toBe("31");
    save();
    await page.finishSave();
    expect(page.sent[1]).toMatchObject({
      version: NEXT,
      payload: { statePensionQualifyingYears: 31, statePensionAnnualForecastGbp: 9000 },
    });
  });

  it("says so before saving over a box changed elsewhere that the page has read since", async () => {
    const page = await openPage();
    typeIn(YEARS, "31");
    await page.readAgainWith({
      statePensionQualifyingYears: 20,
      statePensionAnnualForecastGbp: 9000,
    });
    expect(box(YEARS).value).toBe("31");
    save();
    expect(screen.getByText(CONFLICT_MESSAGE)).toBeTruthy();
    expect(page.sent).toHaveLength(0);
    save();
    await page.finishSave();
    expect(page.sent[0]).toMatchObject({
      version: NEXT,
      payload: { statePensionQualifyingYears: 31 },
    });
  });

  it("says so again when the plan changes elsewhere once more after a refused save", async () => {
    const page = await openPage();
    typeIn(YEARS, "31");
    page.changeElsewhere({ statePensionQualifyingYears: 20 });
    save();
    await page.finishSave();
    typeIn("sp-age-input", "68");
    await page.readAgainWith({
      statePensionAge: 66,
      statePensionAnnualForecastGbp: 9000,
      updatedAt: LAST,
    });
    save();
    expect(page.sent).toHaveLength(1);
    save();
    await page.finishSave();
    expect(page.sent[1]).toMatchObject({ version: LAST, payload: { statePensionAge: 68 } });
  });

  it("goes through at the next press when the page read the change before the save was refused", async () => {
    const page = await openPage();
    typeIn(YEARS, "31");
    page.changeElsewhere({});
    save();
    await page.readAgainWith({
      statePensionQualifyingYears: 20,
      statePensionAnnualForecastGbp: 9000,
    });
    await page.finishSave();
    expect(screen.getByText(CONFLICT_MESSAGE)).toBeTruthy();
    save();
    await page.finishSave();
    expect(page.sent[1]).toMatchObject({
      version: NEXT,
      payload: { statePensionQualifyingYears: 31 },
    });
  });
});

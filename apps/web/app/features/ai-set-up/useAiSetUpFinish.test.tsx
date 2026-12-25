import { AI_SET_UP } from "@flump/copy/aiSetUp";
import { NO_LEFT_OUT_VALUES } from "@flump/finance-engine/onboarding";
import type { LeftOutValues } from "@flump/finance-engine/onboarding";
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { RolloutFeaturesContext } from "~/hooks/useRolloutFeatures";
import { AI_SET_UP_OPEN } from "./testing";
import { useAiSetUpFinish } from "./useAiSetUpFinish";

interface SavedChange {
  enabledPages?: Array<string>;
}
interface SavedLine {
  amount: number;
}

interface SavedAnswers {
  taxRegion?: string;
  studentLoanPlans?: Array<string>;
}

const { navigate, updateProfile, apiFetch, profile, held, answers } = vi.hoisted(() => ({
  navigate: vi.fn<(to: string) => Promise<void>>(),
  updateProfile: vi.fn<(change: SavedChange, options: object) => Promise<void>>(),
  apiFetch: vi.fn<(path: string, request: { body: SavedLine }) => Promise<object>>(),
  profile: {
    onboardingCompleted: true,
    country: "GB",
    introsSeen: ["tour"],
    enabledPages: ["accounts", "budget", "savings", "splitCosts"],
  },
  answers: new Array<SavedAnswers>(),
  held: { accounts: new Array<object>(), entries: new Array<object>() },
}));

vi.mock("react-router", () => ({ useNavigate: () => navigate }));
vi.mock("~/hooks/useUserProfile", () => ({
  useUserProfile: () => ({ updateProfile, profile: { ...profile, ...answers.at(-1) } }),
}));
vi.mock("~/services/api-client", () => ({
  apiFetch: (...args: Parameters<typeof apiFetch>) => apiFetch(...args),
  apiFetchAll: async (path: string) => (path === "/accounts" ? held.accounts : held.entries),
}));

const setup = (features = AI_SET_UP_OPEN) =>
  renderHook(useAiSetUpFinish, {
    wrapper: ({ children }) => (
      <RolloutFeaturesContext.Provider value={features}>{children}</RolloutFeaturesContext.Provider>
    ),
  });

const TYPED: LeftOutValues = {
  age: null,
  grossSalary: 32_000,
  monthlyTakeHome: null,
  taxRegion: "ENGLAND",
};
const saves = () => updateProfile.mock.calls.map(([change]) => change);
const press = async ({ result }: ReturnType<typeof setup>, typed: LeftOutValues) => {
  await act(async () => {
    result.current.finish(typed);
  });
};

describe("useAiSetUpFinish", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ now: new Date("2026-12-24T12:00:00Z"), toFake: ["Date"] });
    answers.length = 0;
    updateProfile.mockResolvedValue(undefined);
    apiFetch.mockResolvedValue({});
    navigate.mockResolvedValue(undefined);
    held.accounts = [{ name: "Visa", type: "Credit Card", balance: -200 }];
    held.entries = [];
  });

  afterEach(() => vi.useRealTimers());

  it("saves what was typed, the pages the file and the picks point to, then the end of set-up", async () => {
    const page = setup();
    await press(page, TYPED);
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/"));
    const [typed, done] = saves();
    expect(typed).toMatchObject({ annualSalary: 32_000, taxRegion: "ENGLAND" });
    expect(typed).not.toHaveProperty("birthYear");
    expect(typed?.enabledPages).toEqual(expect.arrayContaining(["debt", "splitCosts", "budget"]));
    expect(done).toEqual({ onboardingCompleted: true });
    const [path, request] = apiFetch.mock.calls[0] ?? [];
    expect(path).toBe("/budget-entries");
    expect(request?.body).toMatchObject({ isIncome: true, category: "income" });
    // Income tax: (32,000 - 12,570) at 20% = 3,886. National Insurance: 19,430 at 8% = 1,554.40.
    // (32,000 - 5,440.40) / 12 = 2,213.30, saved as 2,213.
    expect(request?.body.amount).toBe(2213);
  });

  it("works the take-home line out with the tax region and student loan already saved", async () => {
    const salaryOnly = { ...NO_LEFT_OUT_VALUES, grossSalary: 60_000 };
    answers.push({ taxRegion: "SCOTLAND" });
    await press(setup(), salaryOnly);
    answers.push({ taxRegion: "SCOTLAND", studentLoanPlans: ["PLAN_4"] });
    await press(setup(), salaryOnly);
    await waitFor(() => expect(navigate).toHaveBeenCalledTimes(2));
    // Income tax: 3,967 at 19% + 12,989 at 20% + 14,136 at 21% + 16,338 at 42% = 13,182.05.
    // National Insurance: 37,700 at 8% + 9,730 at 2% = 3,210.60. 43,607.35 / 12 = 3,633.95.
    // Plan 4 takes 9% of (60,000 - 33,795) = 2,358 more. 41,249.35 / 12 = 3,437.45.
    expect(apiFetch.mock.calls.map(([, { body }]) => body.amount)).toEqual([3634, 3437]);
  });

  it("adds no take-home line beside one the file brought, or when none was typed", async () => {
    held.entries = [{ name: "Wages", category: "income", isIncome: true }];
    const first = setup();
    await press(first, TYPED);
    await waitFor(() => expect(navigate).toHaveBeenCalledTimes(1));
    held.entries = [];
    const second = setup();
    await press(second, NO_LEFT_OUT_VALUES);
    await waitFor(() => expect(navigate).toHaveBeenCalledTimes(2));
    expect(apiFetch).not.toHaveBeenCalled();
  });

  it("adds no take-home line while Budget is closed", async () => {
    const page = setup(AI_SET_UP_OPEN.filter((area) => area !== "budget"));
    await press(page, TYPED);
    await waitFor(() => expect(navigate).toHaveBeenCalled());
    expect(apiFetch).not.toHaveBeenCalled();
  });

  it("does not finish when a save fails, and a second try adds nothing twice", async () => {
    updateProfile.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error("offline"));
    const page = setup();
    await press(page, TYPED);
    await waitFor(() => expect(page.result.current.error).toBe(AI_SET_UP.finish.failed));
    expect(navigate).not.toHaveBeenCalled();
    held.entries = apiFetch.mock.calls.map(([, { body }]) => body);
    await press(page, TYPED);
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/"));
    expect(apiFetch).toHaveBeenCalledTimes(1);
  });

  it("never sets up as finished when the take-home line cannot be saved", async () => {
    apiFetch.mockRejectedValue(new Error("offline"));
    const page = setup();
    await press(page, TYPED);
    await waitFor(() => expect(page.result.current.error).toBe(AI_SET_UP.finish.failed));
    expect(saves()).not.toContainEqual({ onboardingCompleted: true });
  });
});

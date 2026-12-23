import { CreateAccountResponse } from "@flump/api-contract";
import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { deriveOnboardingSummary } from "./deriveOnboardingSummary";
import { INITIAL_VALUES } from "./types";
import type { OnboardingValues } from "./types";
import {
  FINISH_ERROR,
  MORTGAGE_WITH_PROPERTY_ACTION,
  onboardingProfileUpdate,
  PARTIAL_FINISH_ERROR,
  pagesToSaveOnFinish,
  sectionsToSaveOnFinish,
  useFinishOnboarding,
} from "./useFinishOnboarding";

const { navigate, updateProfile, apiFetch, profileState } = vi.hoisted(() => ({
  navigate: vi.fn(),
  updateProfile: vi.fn(),
  apiFetch:
    vi.fn<
      (
        endpoint: string,
        init?: { method?: string; body?: { type?: string }; schema?: object },
      ) => Promise<object>
    >(),
  profileState: { current: { onboardingCompleted: false, country: "GB" } },
}));

vi.mock("react-router", () => ({ useNavigate: () => navigate }));
vi.mock("~/hooks/useUserProfile", () => ({
  useUserProfile: () => ({ updateProfile, profile: profileState.current }),
}));
// One mock for both: the existing-row lookups go through apiFetchAll.
vi.mock("~/services/api-client", () => ({
  apiFetch: (...args: Parameters<typeof apiFetch>) => apiFetch(...args),
  apiFetchAll: (...args: Parameters<typeof apiFetch>) => apiFetch(...args),
}));
vi.mock("./notify", () => ({ useOnboardingNotify: () => vi.fn() }));
vi.mock("@flump/finance-engine", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@flump/finance-engine")>()),
  clearOnboardingSeed: vi.fn(),
}));

const values: OnboardingValues = {
  ...INITIAL_VALUES,
  incomeMode: "net",
  monthlyTakeHome: 3000,
  taxRegion: "ENGLAND",
  cashSavings: 5000,
};

const setup = () => renderHook(() => useFinishOnboarding(values, deriveOnboardingSummary(values)));

/** Lookups return no existing rows; every POST rejects. */
const seedingFails = () =>
  apiFetch.mockImplementation((_endpoint: string, init?: { method?: string }) =>
    init?.method === "POST" ? Promise.reject(new Error("offline")) : Promise.resolve([]),
  );

describe("useFinishOnboarding", () => {
  beforeEach(() => {
    navigate.mockReset();
    updateProfile.mockReset();
    apiFetch.mockReset();
    profileState.current = { onboardingCompleted: false, country: "GB" };
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("starts idle with nothing saved", () => {
    const { result } = setup();
    expect(result.current.saveState).toBe("idle");
    expect(result.current.profileSaved).toBe(false);
    expect(result.current.error).toBeNull();
  });

  it("reports nothing confirmed when the profile save fails", async () => {
    updateProfile.mockRejectedValue(new Error("offline"));
    const track = vi.fn();
    Object.assign(window, { umami: { track } });
    const { result } = setup();
    await act(() => result.current.finish());
    // Not counted as setup done.
    expect(track).not.toHaveBeenCalled();
    Reflect.deleteProperty(window, "umami");
    expect(result.current.error).toBe(FINISH_ERROR);
    expect(result.current.profileSaved).toBe(false);
    expect(result.current.saveState).toBe("unconfirmed");
    expect(navigate).not.toHaveBeenCalled();
  });

  it("reports a partial save when the profile saved but seeding failed", async () => {
    updateProfile.mockResolvedValue(undefined);
    seedingFails();
    const { result } = setup();
    await act(() => result.current.finish());
    expect(result.current.error).toBe(PARTIAL_FINISH_ERROR);
    expect(result.current.profileSaved).toBe(true);
    expect(result.current.saveState).toBe("partial");
    // onboardingCompleted is never set after a failed seed.
    expect(updateProfile).toHaveBeenCalledTimes(1);
    expect(navigate).not.toHaveBeenCalled();
  });

  it("navigates home once everything is saved, and counts setup as done", async () => {
    updateProfile.mockResolvedValue(undefined);
    apiFetch.mockResolvedValue([]);
    const track = vi.fn();
    Object.assign(window, { umami: { track } });
    const { result } = setup();
    await act(() => result.current.finish());
    expect(track.mock.calls).toEqual([["setup-done"]]);
    Reflect.deleteProperty(window, "umami");
    expect(result.current.error).toBeNull();
    expect(updateProfile).toHaveBeenLastCalledWith(
      { onboardingCompleted: true },
      { reload: false },
    );
    expect(navigate).toHaveBeenCalledWith("/");
  });

  it("saves net pay when salary sacrifice was never asked, the method the summary used", async () => {
    // Never asked in onboarding: the take-home in the summary (and the budget income row) is
    // worked out as net pay, so the profile must say so too rather than a salary-sacrifice default.
    updateProfile.mockResolvedValue(undefined);
    apiFetch.mockResolvedValue([]);
    const { result } = setup();
    await act(() => result.current.finish());
    expect(updateProfile.mock.calls[0]?.[0]).toMatchObject({ isSalarySacrifice: false });
  });

  it("leaves a saved salary-sacrifice choice alone when onboarding is run again", async () => {
    profileState.current = { onboardingCompleted: true, country: "GB" };
    updateProfile.mockResolvedValue(undefined);
    apiFetch.mockResolvedValue([]);
    const { result } = setup();
    await act(() => result.current.finish());
    expect(updateProfile.mock.calls[0]?.[0]).not.toHaveProperty("isSalarySacrifice");
  });

  it("saves an answer given in onboarding even when run again", async () => {
    profileState.current = { onboardingCompleted: true, country: "GB" };
    updateProfile.mockResolvedValue(undefined);
    apiFetch.mockResolvedValue([]);
    const answered: OnboardingValues = { ...values, isSalarySacrifice: true };
    const { result } = renderHook(() =>
      useFinishOnboarding(answered, deriveOnboardingSummary(answered)),
    );
    await act(() => result.current.finish());
    expect(updateProfile.mock.calls[0]?.[0]).toMatchObject({ isSalarySacrifice: true });
  });

  it("saves an outright owner's home estimate as a Property account, so net worth counts it", async () => {
    updateProfile.mockResolvedValue(undefined);
    apiFetch.mockResolvedValue([]);
    const owner: OnboardingValues = {
      ...values,
      housingStatus: "own_outright",
      propertyValue: 310_000,
    };
    const { result } = renderHook(() => useFinishOnboarding(owner, deriveOnboardingSummary(owner)));
    await act(() => result.current.finish());
    expect(apiFetch).toHaveBeenCalledWith("/accounts", {
      method: "POST",
      body: {
        name: "Home (your estimate)",
        type: "Property",
        accountSubtype: "home",
        balance: 310_000,
        isCurrent: true,
      },
      schema: CreateAccountResponse,
    });
  });

  it("saves a mortgage and its home with one linked call through the route action (slice 4)", async () => {
    updateProfile.mockResolvedValue(undefined);
    apiFetch.mockResolvedValue([]);
    const pairFetch = vi.fn<typeof fetch>().mockResolvedValue(new Response("{}", { status: 201 }));
    vi.stubGlobal("fetch", pairFetch);
    try {
      const owner: OnboardingValues = {
        ...values,
        housingStatus: "mortgage",
        propertyValue: 310_000,
        mortgageBalance: 186_000,
      };
      const { result } = renderHook(() =>
        useFinishOnboarding(owner, deriveOnboardingSummary(owner)),
      );
      await act(() => result.current.finish());
      expect(pairFetch).toHaveBeenCalledTimes(1);
      const [url, init] = pairFetch.mock.calls[0];
      expect(url).toBe(MORTGAGE_WITH_PROPERTY_ACTION);
      expect(init?.method).toBe("POST");
      expect(JSON.parse(String(init?.body))).toEqual({
        key: expect.any(String),
        payload: {
          mortgage: {
            name: "Residential Mortgage",
            accountSubtype: "residential_mortgage",
            balance: 186_000,
            isCurrent: true,
          },
          property: { name: "Home (your estimate)", balance: 310_000 },
        },
      });
      // Neither half goes through the browser's /api proxy on its own.
      const accountPosts = apiFetch.mock.calls
        .filter(([endpoint, init]) => endpoint === "/accounts" && init?.method === "POST")
        .map(([, init]) => init?.body?.type);
      expect(accountPosts).not.toContain("Mortgage");
      expect(accountPosts).not.toContain("Property");
      expect(
        apiFetch.mock.calls.some(([endpoint]) => endpoint === "/accounts/mortgage-with-property"),
      ).toBe(false);
      expect(result.current.error).toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("stays on the page with an error when the route action refuses the pair", async () => {
    updateProfile.mockResolvedValue(undefined);
    apiFetch.mockResolvedValue([]);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 400 })));
    try {
      const owner: OnboardingValues = {
        ...values,
        housingStatus: "mortgage",
        propertyValue: 310_000,
        mortgageBalance: 186_000,
      };
      const { result } = renderHook(() =>
        useFinishOnboarding(owner, deriveOnboardingSummary(owner)),
      );
      await act(() => result.current.finish());
      expect(result.current.error).toBe(PARTIAL_FINISH_ERROR);
      expect(updateProfile).not.toHaveBeenCalledWith({ onboardingCompleted: true });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("adds only the missing home when a retry finds the mortgage saved", async () => {
    updateProfile.mockResolvedValue(undefined);
    apiFetch.mockImplementation((endpoint: string, init?: { method?: string }) => {
      if (init?.method === "POST") {
        return Promise.resolve({});
      }
      return Promise.resolve(
        endpoint === "/accounts"
          ? [{ name: "Residential Mortgage", type: "Mortgage", balance: -186_000 }]
          : [],
      );
    });
    const owner: OnboardingValues = {
      ...values,
      housingStatus: "mortgage",
      propertyValue: 310_000,
      mortgageBalance: 186_000,
    };
    const { result } = renderHook(() => useFinishOnboarding(owner, deriveOnboardingSummary(owner)));
    await act(() => result.current.finish());
    expect(apiFetch).toHaveBeenCalledWith("/accounts", {
      method: "POST",
      body: {
        name: "Home (your estimate)",
        balance: 310_000,
        type: "Property",
        accountSubtype: "home",
        isCurrent: true,
      },
      schema: CreateAccountResponse,
    });
    expect(
      apiFetch.mock.calls.some(([endpoint]) => endpoint === "/accounts/mortgage-with-property"),
    ).toBe(false);
  });

  it("still adds the home for someone whose only property is a buy-to-let one", async () => {
    updateProfile.mockResolvedValue(undefined);
    const rental = { name: "Flat", type: "Property", accountSubtype: "rental", balance: 200_000 };
    apiFetch.mockImplementation((endpoint: string, init?: { method?: string }) =>
      Promise.resolve(init?.method === "POST" ? {} : endpoint === "/accounts" ? [rental] : []),
    );
    const owner: OnboardingValues = {
      ...values,
      housingStatus: "own_outright",
      propertyValue: 310_000,
    };
    const { result } = renderHook(() => useFinishOnboarding(owner, deriveOnboardingSummary(owner)));
    await act(() => result.current.finish());
    const posted = apiFetch.mock.calls.flatMap(([, init]) => init?.body?.type ?? []);
    expect(posted).toContain("Property");
  });

  it("does not add the typed savings beside savings an import already added", async () => {
    updateProfile.mockResolvedValue(undefined);
    apiFetch.mockImplementation((endpoint: string, init?: { method?: string }) =>
      Promise.resolve(
        init?.method === "POST"
          ? {}
          : endpoint === "/accounts"
            ? [{ name: "Easy access saver", type: "Saving", balance: 5200 }]
            : [],
      ),
    );
    const { result } = setup();
    await act(() => result.current.finish());
    const posted = apiFetch.mock.calls.flatMap(([endpoint, init]) =>
      init?.method === "POST" ? endpoint : [],
    );
    expect(posted).toEqual(["/budget-entries"]);
    expect(result.current.error).toBeNull();
  });

  it("never seeds a second home when any Property account already exists (re-run)", async () => {
    updateProfile.mockResolvedValue(undefined);
    apiFetch.mockImplementation((endpoint: string, init?: { method?: string }) => {
      if (init?.method === "POST") {
        return Promise.resolve({});
      }
      return Promise.resolve(
        endpoint === "/accounts" ? [{ name: "Our house", type: "Property", balance: 400_000 }] : [],
      );
    });
    const owner: OnboardingValues = {
      ...values,
      housingStatus: "mortgage",
      propertyValue: 310_000,
      mortgageBalance: 186_000,
    };
    const { result } = renderHook(() => useFinishOnboarding(owner, deriveOnboardingSummary(owner)));
    await act(() => result.current.finish());
    const posted = apiFetch.mock.calls
      .filter(([, init]) => init?.method === "POST")
      .map(([, init]) => init?.body);
    expect(posted.some((body) => body?.type === "Property")).toBe(false);
    // The other baseline rows are still seeded.
    expect(posted.some((body) => body?.type === "Mortgage")).toBe(true);
  });
});

// The Dashboard reads selectTakeHome over the saved profile; the saved profile is built from
// exactly what Finish sends. Rates are pinned to 2026/27.
const dashboardMonthly = async (vals: OnboardingValues): Promise<number | null> => {
  const { profileFactsFromProfile, selectTakeHome } = await import("@flump/finance-engine");
  const summary = deriveOnboardingSummary(vals);
  const saved = onboardingProfileUpdate(vals, summary, { firstRun: true });
  const figure = selectTakeHome(profileFactsFromProfile(saved));
  return figure.status === "known" ? figure.value.monthly : null;
};

describe("onboarding take-home equals the Dashboard's after finishing", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-19T12:00:00Z"));
    return () => vi.useRealTimers();
  });

  it("salary mode, £30,000 at 5% in England: £1,993 a month on both", async () => {
    const gross: OnboardingValues = {
      ...INITIAL_VALUES,
      incomeMode: "gross",
      grossSalary: 30_000,
      employmentType: "employed",
      taxRegion: "ENGLAND",
      pensionPercent: 5,
    };
    // 2026/27, England, net pay: pension 30,000 x 5% = 1,500; tax (30,000 - 1,500 - 12,570) x 20%
    // = 3,186; NI (30,000 - 12,570) x 8% = 1,394.40; 30,000 - 1,500 - 3,186 - 1,394.40 =
    // 23,919.60 a year; / 12 = 1,993.30, so £1,993 a month.
    expect(deriveOnboardingSummary(gross).monthlyTakeHome).toBe(1993);
    expect(await dashboardMonthly(gross)).toBe(1993);
    const saved = onboardingProfileUpdate(gross, deriveOnboardingSummary(gross), {
      firstRun: true,
    });
    expect(saved.annualSalary).toBe(30_000);
    // Not a typed figure: the engine works it out from the salary.
    expect(saved.monthlyTakeHome).toBeNull();
    expect(saved.pensionPercent).toBe(5);
  });

  it("take-home mode, £2,500 typed: £2,500 a month on both, with no salary saved", async () => {
    const net: OnboardingValues = {
      ...INITIAL_VALUES,
      incomeMode: "net",
      monthlyTakeHome: 2500,
      taxRegion: "ENGLAND",
    };
    expect(deriveOnboardingSummary(net).monthlyTakeHome).toBe(2500);
    expect(await dashboardMonthly(net)).toBe(2500);
    const saved = onboardingProfileUpdate(net, deriveOnboardingSummary(net), { firstRun: true });
    // Typed net pay is never turned into a salary (2,500 x 12 is not pay before tax).
    expect(saved.annualSalary).toBeNull();
    expect(saved.monthlyTakeHome).toBe(2500);
  });

  it("never saves a blank pension, not as 0 and not presumed", () => {
    const blank: OnboardingValues = {
      ...INITIAL_VALUES,
      incomeMode: "gross",
      grossSalary: 30_000,
      taxRegion: "ENGLAND",
    };
    const saved = onboardingProfileUpdate(blank, deriveOnboardingSummary(blank), {
      firstRun: true,
    });
    expect(saved).not.toHaveProperty("pensionPercent");
    expect(saved).not.toHaveProperty("pensionEmployerPercent");
    // A typed 0 is an answer and is saved.
    const none = onboardingProfileUpdate(
      { ...blank, pensionPercent: 0 },
      deriveOnboardingSummary(blank),
      { firstRun: true },
    );
    expect(none.pensionPercent).toBe(0);
  });
});

describe("pagesToSaveOnFinish", () => {
  it("keeps Group expenses once the tour is seen, since only the person switches it on", () => {
    const saved = { introsSeen: ["tour" as const], enabledPages: ["budget", "splitCosts"] };
    expect(pagesToSaveOnFinish(INITIAL_VALUES, saved)).toContain("splitCosts");
  });

  const selfEmployed: OnboardingValues = { ...INITIAL_VALUES, employmentType: "self-employed" };

  it("adds invoicing and tax for someone self-employed", () => {
    const pages = pagesToSaveOnFinish(selfEmployed, { enabledPages: [] });
    expect(pages).toEqual(expect.arrayContaining(["tax", "invoicing"]));
    expect(pages).not.toContain("landlord");
  });

  it("adds landlord when the profile says there is rental income", () => {
    const pages = pagesToSaveOnFinish(INITIAL_VALUES, { enabledPages: [], hasRentalIncome: true });
    expect(pages).toContain("landlord");
  });

  it("keeps a section switch already turned on, once, and nothing turned off", () => {
    const pages = pagesToSaveOnFinish(selfEmployed, {
      enabledPages: ["accounts", "landlord", "invoicing"],
      introsSeen: ["tour"],
    });
    expect(pages.filter((key) => key === "invoicing")).toHaveLength(1);
    expect(pages).toContain("landlord");
    expect(pagesToSaveOnFinish(INITIAL_VALUES, { enabledPages: ["accounts"] })).not.toContain(
      "landlord",
    );
  });

  it("does not read stored defaults as switch choices for someone who never saw the tour", () => {
    // A renter whose profile still holds the default list, mortgage included, from before the tour.
    const renter: OnboardingValues = { ...INITIAL_VALUES, housingStatus: "renting" };
    const stored = { enabledPages: ["accounts", "budget", "mortgage", "landlord"], introsSeen: [] };
    expect(pagesToSaveOnFinish(renter, stored)).not.toContain("mortgage");
    expect(pagesToSaveOnFinish(renter, stored)).not.toContain("landlord");
    // Once the tour is seen, the saved switches are the person's own choice and are kept.
    expect(pagesToSaveOnFinish(renter, { ...stored, introsSeen: ["tour"] })).toEqual(
      expect.arrayContaining(["mortgage", "landlord"]),
    );
  });
});

describe("what the last step switched off", () => {
  const saved = {
    introsSeen: ["tour"],
    enabledPages: ["accounts", "budget", "debt"],
    country: "GB",
  };

  it("is left out, whether it was picked or an answer pointed to it", () => {
    const owner: OnboardingValues = { ...INITIAL_VALUES, housingStatus: "mortgage" };
    expect(pagesToSaveOnFinish(owner, saved)).toEqual(expect.arrayContaining(["debt", "mortgage"]));
    const pages = pagesToSaveOnFinish(owner, saved, { debt: false, mortgage: false });
    expect(pages).not.toContain("debt");
    expect(pages).not.toContain("mortgage");
  });

  it("reads the picks set-up opened with, not a list an earlier try has changed", () => {
    const tried = { ...saved, enabledPages: ["accounts", "budget"] };
    expect(pagesToSaveOnFinish(INITIAL_VALUES, tried, {}, ["debt"])).toContain("debt");
  });
});

describe("sectionsToSaveOnFinish", () => {
  it("is the sections of the pages, less one the person had hidden on Home", () => {
    const pages = ["accounts", "budget", "savings", "invoicing"] as const;
    expect(sectionsToSaveOnFinish(pages, null, false)).toEqual(["budget", "savings"]);
    expect(
      sectionsToSaveOnFinish(
        pages,
        { enabledPages: ["accounts", "budget"], dashboardWidgets: [] },
        true,
      ),
    ).toEqual(["savings"]);
  });

  it("gives a page switched on without its section one, for someone who has not seen Home", () => {
    expect(
      sectionsToSaveOnFinish(
        ["budget", "tax"],
        { enabledPages: ["accounts", "budget", "tax"], dashboardWidgets: ["budget"] },
        false,
      ),
    ).toEqual(["budget", "tax"]);
  });
});

describe("useFinishOnboarding outside the UK", () => {
  it("saves no salary, loan plan or UK-only section", async () => {
    updateProfile.mockReset().mockResolvedValue({});
    apiFetch.mockReset().mockResolvedValue([]);
    profileState.current = { onboardingCompleted: false, country: "IE" };
    const answers = { ...values, taxRegion: null, employmentType: "self-employed" as const };
    const { result } = renderHook(() =>
      useFinishOnboarding(answers, deriveOnboardingSummary(answers, { ukRules: false })),
    );
    await act(() => result.current.finish());
    const [sent] = updateProfile.mock.calls[0] ?? [];
    expect(sent).toMatchObject({ monthlyTakeHome: 3000 });
    expect(sent).not.toHaveProperty("annualSalary");
    expect(sent).not.toHaveProperty("studentLoanPlans");
    expect(sent?.enabledPages).toContain("invoicing");
    expect(sent?.enabledPages).not.toContain("tax");
  });
});

import {
  deriveOnboardingSummary,
  draftFromValues,
  inferModules,
  INITIAL_VALUES,
} from "@flump/finance-engine/onboarding";
import type { OnboardingValues } from "@flump/finance-engine/onboarding";
import { bodyField, bodyList, savedFrom } from "../testing/bodies";
import { fail, fakeApi, fakePage, testQueryClient } from "./fakeApi";
import type { FakeRoute } from "./fakeApi";
import {
  finishAfterFile,
  finishOnboarding,
  newFinishMemory,
  saveOnboardingDraft,
} from "./onboarding";
import type { FinishAfterFileInput } from "./onboarding";
import type { AppProfile } from "./profile";
import { queryKeys } from "./queryKeys";

const V1 = "2026-12-01T10:00:00.000Z";
const V2 = "2026-12-01T10:00:01.000Z";
const V3 = "2026-12-01T10:00:02.000Z";

const values = (over: Partial<OnboardingValues> = {}): OnboardingValues => ({
  ...INITIAL_VALUES,
  grossSalary: 48_000,
  taxRegion: "ENGLAND",
  housingStatus: "renting",
  monthlyHousingCost: 1100,
  monthlyOtherOutgoings: 400,
  cashSavings: 5000,
  ...over,
});

const input = (v: OnboardingValues) => ({
  values: v,
  summary: deriveOnboardingSummary(v),
  modules: inferModules(v),
});

const keys = () => {
  let n = 0;
  return () => `key-${++n}`;
};

/** A backend that answers every write, with the profile's version moving on each save. */
function backend(over: Record<string, FakeRoute> = {}) {
  let version = V1;
  const next = () => (version = version === V1 ? V2 : V3);
  return fakeApi({
    "PATCH /user-profile": (body) => savedFrom({}, body, { updatedAt: next() }),
    "GET /accounts": () => [],
    "GET /budget-entries": () => [],
    "POST /accounts": () => ({ id: "00000000-0000-4000-8000-000000000001" }),
    "POST /budget-entries": (body) =>
      savedFrom({ id: "00000000-0000-4000-8000-000000000002" }, body),
    ...over,
  });
}

function cachedProfile(onboardingCompleted = false) {
  const queryClient = testQueryClient();
  queryClient.setQueryData(queryKeys.userProfile(), { onboardingCompleted, updatedAt: V1 });
  return queryClient;
}

describe("finishOnboarding", () => {
  it("saves the landlord and invoicing switches as pages but never as Home sections", async () => {
    const api = backend();
    const v = values({ employmentType: "self-employed" });
    const modules = [...inferModules(v), "landlord" as const];
    await finishOnboarding(
      api.client,
      cachedProfile(),
      { ...input(v), modules },
      newFinishMemory(),
      keys(),
    );
    const body = api.calls[0]?.body;
    expect(bodyList(body, "enabledPages")).toEqual(
      expect.arrayContaining(["tax", "invoicing", "landlord"]),
    );
    const widgets = bodyList(body, "dashboardWidgets");
    expect(widgets).toContain("tax");
    expect(widgets).not.toContain("invoicing");
    expect(widgets).not.toContain("landlord");
  });

  it("saves the engine's profile update and sections, seeds each row once, and finishes last", async () => {
    const api = backend();
    const queryClient = cachedProfile();
    const v = values();
    const result = await finishOnboarding(
      api.client,
      queryClient,
      input(v),
      newFinishMemory(),
      keys(),
    );
    expect(result).toEqual({ status: "saved" });
    const summary = deriveOnboardingSummary(v);
    expect(api.calls[0]).toEqual({
      method: "PATCH",
      path: "/user-profile",
      ifMatch: expect.any(String),
      body: expect.objectContaining({
        annualSalary: 48_000,
        monthlyTakeHome: null,
        taxRegion: "ENGLAND",
        housingStatus: "renting",
        monthlyHousingCost: 1100,
        monthlyOtherOutgoings: 400,
        isSalarySacrifice: false,
        enabledPages: inferModules(v),
        // Accounts has no section of its own on Home.
        dashboardWidgets: inferModules(v).filter((key) => key !== "accounts"),
      }),
    });
    expect(api.calls[0]?.body).not.toHaveProperty("onboardingCompleted");
    // A blank pension is never saved as 0.
    expect(api.calls[0]?.body).not.toHaveProperty("pensionPercent");
    const posts = api.calls.filter((c) => c.method === "POST");
    expect(posts.map((c) => [c.path, bodyField(c.body, "name")])).toEqual([
      ["/accounts", "Cash and emergency savings"],
      ["/budget-entries", "Monthly Take-Home Income"],
      ["/budget-entries", "Rent Payment"],
      ["/budget-entries", "General living and outgoings"],
    ]);
    // The rent is linked, never a typed copy.
    expect(posts[2]?.body).toMatchObject({ amount: 0, linkKind: "housing", isEssential: true });
    expect(posts[1]?.body).toMatchObject({ amount: summary.monthlyTakeHome });
    expect(posts.every((c) => typeof c.idempotencyKey === "string")).toBe(true);
    const last = api.calls.at(-1);
    expect(last).toMatchObject({
      method: "PATCH",
      path: "/user-profile",
      body: { onboardingCompleted: true },
    });
    expect(queryClient.getQueryData(queryKeys.userProfile())).toMatchObject({
      onboardingCompleted: true,
    });
  });

  it("take-home mode saves the typed take-home with no salary", async () => {
    const api = backend();
    const v = values({ incomeMode: "net", grossSalary: null, monthlyTakeHome: 2900 });
    await finishOnboarding(api.client, cachedProfile(), input(v), newFinishMemory(), keys());
    expect(api.calls[0]?.body).toMatchObject({ annualSalary: null, monthlyTakeHome: 2900 });
  });

  it("a failed row leaves setup unfinished; the retry sends only what is missing, with the same key", async () => {
    let failEntries = true;
    const api = backend({
      "POST /budget-entries": (body) => {
        if (failEntries && bodyField(body, "name") === "Rent Payment") {
          fail("server", 500);
        }
        return savedFrom({ id: "00000000-0000-4000-8000-000000000002" }, body);
      },
    });
    const queryClient = cachedProfile();
    const memory = newFinishMemory();
    const make = keys();
    const v = values();
    expect(await finishOnboarding(api.client, queryClient, input(v), memory, make)).toEqual({
      status: "failed",
      profileSaved: true,
    });
    expect(api.calls.some((c) => bodyField(c.body, "onboardingCompleted") === true)).toBe(false);
    const firstRent = api.calls.find((c) => bodyField(c.body, "name") === "Rent Payment");
    api.calls.length = 0;
    failEntries = false;
    expect(await finishOnboarding(api.client, queryClient, input(v), memory, make)).toEqual({
      status: "saved",
    });
    const posts = api.calls.filter((c) => c.method === "POST");
    expect(posts.map((c) => bodyField(c.body, "name"))).toEqual(["Rent Payment"]);
    expect(posts[0]?.idempotencyKey).toBe(firstRent?.idempotencyKey);
  });

  it("skips rows the account already has, by name, and a home when any Property is saved", async () => {
    const api = backend({
      "GET /accounts": () => [
        {
          id: "00000000-0000-4000-8000-000000000003",
          name: "Cash and emergency savings",
          type: "Saving",
          balance: 5000,
        },
        {
          id: "00000000-0000-4000-8000-000000000004",
          name: "My flat",
          type: "Property",
          balance: 250_000,
        },
      ],
      "GET /budget-entries": () => [
        {
          id: "00000000-0000-4000-8000-000000000005",
          name: "Monthly Take-Home Income",
          category: "income",
          amount: 1,
          frequency: "monthly",
          isIncome: true,
        },
      ],
      "POST /accounts/mortgage-with-property": () => ({}),
    });
    const v = values({
      housingStatus: "own_outright",
      monthlyHousingCost: null,
      propertyValue: 300_000,
    });
    await finishOnboarding(api.client, cachedProfile(), input(v), newFinishMemory(), keys());
    const posts = api.calls.filter((c) => c.method === "POST");
    expect(posts.map((c) => bodyField(c.body, "name"))).toEqual(["General living and outgoings"]);
  });

  it("does not add the typed savings beside savings an import already added", async () => {
    const api = backend({
      "GET /accounts": () => [
        {
          id: "00000000-0000-4000-8000-000000000006",
          name: "Easy access saver",
          type: "Saving",
          balance: 5200,
        },
      ],
    });
    await finishOnboarding(api.client, cachedProfile(), input(values()), newFinishMemory(), keys());
    const posts = api.calls.filter((c) => c.method === "POST");
    expect(posts.map((c) => c.path)).not.toContain("/accounts");
    expect(posts.length).toBeGreaterThan(0);
  });

  it("a closed account is not the row: its name and its home are added again", async () => {
    const closed = { balance: 0, closedOn: "2026-11-02" };
    const api = backend({
      "GET /accounts": () => [
        {
          id: "00000000-0000-4000-8000-000000000003",
          name: "Cash and emergency savings",
          type: "Saving",
          ...closed,
        },
        {
          id: "00000000-0000-4000-8000-000000000004",
          name: "My flat",
          type: "Property",
          ...closed,
        },
      ],
      "GET /budget-entries": () => [],
    });
    const v = values({
      housingStatus: "own_outright",
      monthlyHousingCost: null,
      cashSavings: 5000,
      propertyValue: 300_000,
    });
    await finishOnboarding(api.client, cachedProfile(), input(v), newFinishMemory(), keys());
    const added = api.calls
      .filter((c) => c.method === "POST" && c.path === "/accounts")
      .map((c) => bodyField(c.body, "type"));
    expect(added).toContain("Saving");
    expect(added).toContain("Property");
  });

  it("a failed lookup stops before any row is created: nothing on a guess", async () => {
    const api = backend({ "GET /budget-entries": () => fail("server", 500) });
    const result = await finishOnboarding(
      api.client,
      cachedProfile(),
      input(values()),
      newFinishMemory(),
      keys(),
    );
    expect(result).toEqual({ status: "failed", profileSaved: true });
    expect(api.calls.filter((c) => c.method === "POST")).toEqual([]);
  });

  it("looks past the first page for rows an earlier attempt saved", async () => {
    const api = backend({
      "GET /accounts": (query) =>
        bodyField(query, "cursor") === "next"
          ? [
              {
                id: "00000000-0000-4000-8000-000000000003",
                name: "Cash and emergency savings",
                type: "Saving",
                balance: 5000,
              },
            ]
          : fakePage([], "next"),
    });
    await finishOnboarding(api.client, cachedProfile(), input(values()), newFinishMemory(), keys());
    const accountReads = api.calls.filter((c) => c.method === "GET" && c.path === "/accounts");
    expect(accountReads.map((c) => bodyField(c.body, "cursor") ?? null)).toEqual([null, "next"]);
    expect(accountReads.every((c) => bodyField(c.body, "details") === "none")).toBe(true);
    expect(api.calls.some((c) => c.method === "POST" && c.path === "/accounts")).toBe(false);
  });

  it("a 412 on the profile reads it again, so the next try has the new version", async () => {
    const api = backend({
      "PATCH /user-profile": () => fail("client", 412, "precondition_failed"),
    });
    const queryClient = cachedProfile();
    const result = await finishOnboarding(
      api.client,
      queryClient,
      input(values()),
      newFinishMemory(),
      keys(),
    );
    expect(result).toEqual({ status: "failed", profileSaved: false });
    expect(queryClient.getQueryState(queryKeys.userProfile())?.isInvalidated).toBe(true);
  });

  it("any other failure leaves the saved profile as read", async () => {
    const api = backend({ "PATCH /user-profile": () => fail("server", 500) });
    const queryClient = cachedProfile();
    await finishOnboarding(api.client, queryClient, input(values()), newFinishMemory(), keys());
    expect(queryClient.getQueryState(queryKeys.userProfile())?.isInvalidated).toBe(false);
  });

  it("a failed profile save is not partial", async () => {
    const api = backend({ "PATCH /user-profile": () => fail("server", 500) });
    const result = await finishOnboarding(
      api.client,
      cachedProfile(),
      input(values()),
      newFinishMemory(),
      keys(),
    );
    expect(result).toEqual({ status: "failed", profileSaved: false });
    expect(api.calls.map((c) => c.method)).toEqual(["PATCH"]);
  });

  it("a mortgage and its home go in one call", async () => {
    const api = backend({ "POST /accounts/mortgage-with-property": () => ({}) });
    const v = values({
      housingStatus: "mortgage",
      monthlyHousingCost: 900,
      propertyValue: 300_000,
      mortgageBalance: 200_000,
      cashSavings: null,
    });
    await finishOnboarding(api.client, cachedProfile(), input(v), newFinishMemory(), keys());
    expect(api.calls.filter((c) => c.path.startsWith("/accounts") && c.method === "POST")).toEqual([
      expect.objectContaining({
        path: "/accounts/mortgage-with-property",
        body: {
          mortgage: expect.objectContaining({ balance: 200_000 }),
          property: expect.objectContaining({ balance: 300_000 }),
        },
      }),
    ]);
  });
});

describe("saveOnboardingDraft", () => {
  it("saves only the answers given, never onboardingCompleted", async () => {
    const api = backend();
    const queryClient = cachedProfile();
    const v = values({ cashSavings: null });
    const draft = draftFromValues(v);
    expect(await saveOnboardingDraft(api.client, queryClient, draft)).toBe("saved");
    expect(api.calls).toEqual([
      { method: "PATCH", path: "/user-profile", body: draft, ifMatch: expect.any(String) },
    ]);
    expect(draft).not.toHaveProperty("onboardingCompleted");
  });

  it("saves that set-up was left, beside the intros already seen", async () => {
    const api = backend();
    const queryClient = cachedProfile();
    queryClient.setQueryData<AppProfile | null>(queryKeys.userProfile(), (p) =>
      p ? { ...p, introsSeen: ["tour"] } : p,
    );
    await saveOnboardingDraft(api.client, queryClient, {});
    expect(api.calls[0]?.body).toEqual({ introsSeen: ["tour", "setup"] });
  });

  it("a 412 says failed and reads the profile again", async () => {
    const api = backend({
      "PATCH /user-profile": () => fail("client", 412, "precondition_failed"),
    });
    const queryClient = cachedProfile();
    expect(await saveOnboardingDraft(api.client, queryClient, draftFromValues(values()))).toBe(
      "failed",
    );
    expect(queryClient.getQueryState(queryKeys.userProfile())?.isInvalidated).toBe(true);
  });

  it("a failed save says failed", async () => {
    const api = backend({ "PATCH /user-profile": () => fail("server", 500) });
    expect(await saveOnboardingDraft(api.client, cachedProfile(), draftFromValues(values()))).toBe(
      "failed",
    );
  });
});

const typed = { age: null, grossSalary: null, monthlyTakeHome: null, taxRegion: null };
const after = (over: Partial<FinishAfterFileInput> = {}): FinishAfterFileInput => ({
  typed,
  budgetOpen: true,
  picked: [],
  sawHome: false,
  ...over,
});
const profileWith = (
  over: Readonly<Record<string, string | number | boolean | ReadonlyArray<string>>> = {},
) => {
  const queryClient = testQueryClient();
  queryClient.setQueryData(queryKeys.userProfile(), {
    onboardingCompleted: true,
    updatedAt: V1,
    country: "GB",
    ...over,
  });
  return queryClient;
};
const posts = (api: ReturnType<typeof backend>) => api.calls.filter((c) => c.method === "POST");
const account = () => ({
  id: "00000000-0000-4000-8000-000000000009",
  name: "Workplace pension",
  type: "Pension",
  balance: 40_000,
});

describe("finishAfterFile", () => {
  beforeEach(() =>
    jest.useFakeTimers({ now: new Date("2026-12-24T12:00:00Z"), advanceTimers: true }),
  );
  afterEach(() => jest.useRealTimers());

  it.each([
    // Income tax: 3,967 at 19% + 12,989 at 20% + 14,136 at 21% + 16,338 at 42% = 13,182.05.
    // National Insurance: 37,700 at 8% + 9,730 at 2% = 3,210.60. 43,607.35 / 12 = 3,633.95, saved as 3,634.
    ["a saved Scottish tax region", {}, 3634],
    // As above, less Plan 4: 9% of (60,000 - 33,795) = 2,358 a year. 41,249.35 / 12 = 3,437.45, saved as 3,437.
    ["a saved student loan", { studentLoanPlans: ["PLAN_4"] }, 3437],
  ])("works the take-home line out with %s", async (_what, saved, amount) => {
    const api = backend();
    await finishAfterFile(
      api.client,
      profileWith({ taxRegion: "SCOTLAND", ...saved }),
      after({ typed: { ...typed, grossSalary: 60_000 } }),
      newFinishMemory(),
      keys(),
    );
    expect(posts(api).map((c) => bodyField(c.body, "amount"))).toEqual([amount]);
  });

  it("clears nothing the file brought when every answer is skipped", async () => {
    const api = backend();
    const result = await finishAfterFile(
      api.client,
      profileWith({ annualSalary: 41_000 }),
      after(),
      newFinishMemory(),
      keys(),
    );
    expect(result).toEqual({ status: "saved" });
    const saves = api.calls.filter((c) => c.method === "PATCH").map((c) => c.body);
    expect(saves[0]).not.toHaveProperty("annualSalary");
    expect(saves[0]).not.toHaveProperty("taxRegion");
    expect(saves[0]).not.toHaveProperty("birthYear");
    expect(saves[1]).toEqual({ onboardingCompleted: true });
    expect(posts(api)).toEqual([]);
  });

  it("switches on the pages for the accounts the file brought and the areas picked", async () => {
    const api = backend({ "GET /accounts": () => [account()] });
    await finishAfterFile(
      api.client,
      profileWith(),
      after({ picked: ["mortgage"] }),
      newFinishMemory(),
      keys(),
    );
    const pages = bodyList(api.calls.find((c) => c.method === "PATCH")?.body, "enabledPages");
    expect(pages).toEqual(expect.arrayContaining(["pension", "mortgage"]));
    expect(pages).not.toContain("debt");
  });

  it("adds the take-home line only for pay that was typed, with Budget open", async () => {
    const paid = { ...typed, grossSalary: 48_000, taxRegion: "ENGLAND" as const };
    const api = backend();
    await finishAfterFile(
      api.client,
      profileWith(),
      after({ typed: paid }),
      newFinishMemory(),
      keys(),
    );
    expect(posts(api).map((c) => bodyField(c.body, "name"))).toEqual(["Monthly Take-Home Income"]);
    // Income tax: 35,430 at 20% = 7,086. National Insurance: 35,430 at 8% = 2,834.40.
    // 48,000 - 9,920.40 = 38,079.60 a year, 3,173.30 a month, saved as 3,173.
    expect(posts(api).map((c) => bodyField(c.body, "amount"))).toEqual([3173]);
    const closed = backend();
    await finishAfterFile(
      closed.client,
      profileWith(),
      after({ typed: paid, budgetOpen: false }),
      newFinishMemory(),
      keys(),
    );
    expect(posts(closed)).toEqual([]);
  });

  it("a retry sends the same line with the same key, and finishes only then", async () => {
    let down = true;
    const api = backend({
      "POST /budget-entries": (body) =>
        down
          ? fail("server", 500)
          : savedFrom({ id: "00000000-0000-4000-8000-000000000002" }, body),
    });
    const queryClient = profileWith();
    const memory = newFinishMemory();
    const make = keys();
    const paid = after({ typed: { ...typed, grossSalary: 48_000, taxRegion: "ENGLAND" } });
    expect(await finishAfterFile(api.client, queryClient, paid, memory, make)).toEqual({
      status: "failed",
      profileSaved: true,
    });
    expect(api.calls.some((c) => bodyField(c.body, "onboardingCompleted") === true)).toBe(false);
    down = false;
    expect(await finishAfterFile(api.client, queryClient, paid, memory, make)).toEqual({
      status: "saved",
    });
    const sent = posts(api).map((c) => c.idempotencyKey);
    expect(sent).toHaveLength(2);
    expect(sent[0]).toBe(sent[1]);
  });
});

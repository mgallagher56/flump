import { clearOnboardingSeed, persistOnboardingSeed } from "@flump/finance-engine";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { Mock } from "vite-plus/test";
import { isFocusedShell } from "~/features/onboarding/focusedShell";
import OnboardingRoute, { handle } from "./app.onboarding";

const mockUpdateProfile = vi.fn().mockResolvedValue(undefined);
const mockNavigate = vi.fn();
const mockNotify = vi.fn();

let mockActionData: unknown;
let mockLoaderData: unknown;

import {
  accountWithDetailsFixture,
  budgetEntryFixture,
  contractBody,
  jsonResponse,
} from "~/test/fixtures/contractResponses";

vi.mock("react-router", () => ({
  useActionData: () => mockActionData,
  useLoaderData: () => mockLoaderData,
  useNavigate: () => mockNavigate,
  Link: ({ children, to, className }: { children?: ReactNode; to: string; className?: string }) => (
    <a className={className} href={to}>
      {children}
    </a>
  ),
}));

vi.mock("~/hooks/useUserProfile", () => ({
  DEFAULT_PROFILE: {
    enabledPages: ["accounts", "budget", "savings", "pension", "mortgage", "tax"],
  },
  useUserProfile: () => ({
    updateProfile: mockUpdateProfile,
    profile: (mockLoaderData as { userProfile?: unknown } | undefined)?.userProfile,
  }),
}));

vi.mock("~/features/onboarding/notify", () => ({
  useOnboardingNotify: () => mockNotify,
}));

const typeInto = (label: RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const chooseRegion = (region = "ENGLAND") =>
  fireEvent.change(screen.getByLabelText(/where do you pay tax/i), { target: { value: region } });
const next = () => fireEvent.click(screen.getByRole("button", { name: /^next/i }));
const skip = () => fireEvent.click(screen.getByRole("button", { name: "Skip this step" }));
const back = () => fireEvent.click(screen.getByRole("button", { name: "Back" }));
const stepHeading = (name: string | RegExp) => screen.getByRole("heading", { level: 2, name });
/** Income -> Housing -> Savings -> Review. */
const goToReview = () => {
  next();
  next();
  next();
};
const finishButton = () =>
  screen.getByRole("button", { name: /finish and open home/i }) as HTMLButtonElement;
const clickFinish = () => fireEvent.click(finishButton());

// Lists (GET) answer with an empty array; creates (POST) answer with a contract-valid record.
const okFetch = async (url: RequestInfo | URL, init?: RequestInit) =>
  init?.method === "POST"
    ? jsonResponse(
        contractBody("POST", new URL(String(url), "http://x").pathname.replace(/^\/api/, "")),
      )
    : new Response("[]", { status: 200 });
const posts = (fetchMock: Mock<typeof fetch>, suffix: string) =>
  fetchMock.mock.calls.filter(([u, init]) => String(u).endsWith(suffix) && init?.method === "POST");
/** The parsed JSON bodies of these calls, in order. */
const sentBodies = (calls: Array<Parameters<typeof fetch>>) => {
  const bodies: Array<unknown> = [];
  for (const [, init] of calls) {
    bodies.push(JSON.parse(String(init?.body)));
  }
  return bodies;
};
/** The `name` field of a sent body, when it has one. */
const nameOf = (body: unknown): string | undefined =>
  typeof body === "object" && body !== null && "name" in body && typeof body.name === "string"
    ? body.name
    : undefined;

const fillAndFinish = (opts: { cash?: string; pot?: string } = { cash: "5000", pot: "15000" }) => {
  render(<OnboardingRoute />);
  typeInto(/yearly salary before tax/i, "45000");
  chooseRegion();
  next();
  next();
  if (opts.cash) {
    typeInto(/cash and isa savings/i, opts.cash);
  }
  if (opts.pot) {
    typeInto(/^pension pot/i, opts.pot);
  }
  next();
  clickFinish();
};

const switchDebtOffOnReview = () => {
  typeInto(/yearly salary before tax/i, "45000");
  chooseRegion();
  next();
  next();
  next();
  fireEvent.click(screen.getByTestId("review-switch-debt"));
};

describe("OnboardingRoute (4-step flow)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearOnboardingSeed();
    mockActionData = undefined;
    // The tour is seen, with Cards and loans and Pension picked, so every figure is asked for.
    mockLoaderData = {
      userProfile: {
        country: "GB",
        introsSeen: ["tour"],
        enabledPages: ["accounts", "budget", "savings", "debt", "pension"],
      },
    };
    vi.stubGlobal("ENV", { VITE_API_URL: "https://api.example.test" });
    globalThis.fetch = vi.fn<typeof fetch>().mockImplementation(okFetch);
  });

  it("shows a failed action's error in an alert", () => {
    mockActionData = { success: false, error: "We couldn't reach the server. Please try again." };
    render(<OnboardingRoute />);
    expect(screen.getByRole("alert").textContent).toBe(
      "We couldn't reach the server. Please try again.",
    );
  });

  it("shows no alert when there is no action error", () => {
    render(<OnboardingRoute />);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("renders the income step by default with the stepper and live summary", () => {
    render(<OnboardingRoute />);
    expect(stepHeading("Income")).toBeDefined();
    expect(screen.getByRole("list", { name: /setup progress/i })).toBeDefined();
    expect(screen.getByLabelText(/your age/i)).toBeDefined();
    expect(screen.getByLabelText(/yearly salary before tax/i)).toBeDefined();
    expect(screen.getByRole("radio", { name: /self-employed/i })).toBeDefined();
    // One live figure: the monthly take-home.
    expect(screen.getByText("Monthly take-home pay (estimate)")).toBeDefined();
    expect(screen.queryByText("Monthly surplus")).toBeNull();
    expect(screen.queryByText("Starting net worth")).toBeNull();
  });

  it("is a focused shell: logo, stepper and Save and exit, with no app navigation", () => {
    render(<OnboardingRoute />);
    expect(screen.getByRole("heading", { level: 1, name: "Set up Flump" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Save and exit" })).toBeDefined();
    // The stepper is the only way between steps: no app nav and no repeated "Go to a step" row.
    expect(screen.queryByRole("navigation")).toBeNull();
    expect(handle).toEqual({ focusedShell: true });
    expect(isFocusedShell([{ handle }])).toBe(true);
  });

  it("Save and exit keeps the answers given so far and leaves setup unfinished", async () => {
    render(<OnboardingRoute />);
    typeInto(/yearly salary before tax/i, "45000");
    chooseRegion();
    fireEvent.click(screen.getByRole("button", { name: "Save and exit" }));
    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith("/app/accounts"));
    // How the person earns was not touched, so a saved answer is left as it is.
    expect(mockUpdateProfile).toHaveBeenCalledWith({
      annualSalary: 45_000,
      taxRegion: "ENGLAND",
      introsSeen: ["tour", "setup"],
    });
  });

  it("picks up saved answers after Save and exit, leaving housing unanswered", () => {
    mockLoaderData = {
      userProfile: { onboardingCompleted: false, annualSalary: 52_000, taxRegion: "WALES" },
    };
    render(<OnboardingRoute />);
    expect((screen.getByLabelText(/yearly salary before tax/i) as HTMLInputElement).value).toBe(
      "52,000",
    );
    next();
    for (const radio of screen.getAllByRole("radio") as Array<HTMLInputElement>) {
      expect(radio.checked).toBe(false);
    }
  });

  it("shows Skip this step only on optional steps, as a text link", () => {
    render(<OnboardingRoute />);
    expect(screen.queryByRole("button", { name: /skip/i })).toBeNull();
    next();
    expect(screen.getByRole("button", { name: "Skip this step" })).toBeDefined();
    next();
    expect(screen.getByRole("button", { name: "Skip this step" })).toBeDefined();
    next();
    // Stepper steps can read "Skipped" now; only the step action is checked here.
    expect(screen.queryByRole("button", { name: "Skip this step" })).toBeNull();
  });

  it("does not claim a setup time", () => {
    const { container } = render(<OnboardingRoute />);
    expect(container.textContent).not.toMatch(/\d+\s*seconds/i);
  });

  it("offers typical salary presets without the £105,000 band", () => {
    render(<OnboardingRoute />);
    const presets = screen.getByRole("group", { name: /example salaries/i });
    expect(presets.textContent).toContain("£32,000");
    expect(presets.textContent).toContain("£45,000");
    expect(presets.textContent).toContain("£65,000");
    expect(presets.textContent).not.toContain("105,000");
    fireEvent.click(screen.getByRole("button", { name: "£45,000" }));
    expect((screen.getByLabelText(/yearly salary before tax/i) as HTMLInputElement).value).toBe(
      "45,000",
    );
  });

  it("advances to housing and shows mortgage fields when Mortgage is chosen", () => {
    render(<OnboardingRoute />);
    next();
    expect(stepHeading(/housing/i)).toBeDefined();
    expect(screen.getByRole("group", { name: /your housing/i })).toBeDefined();
    // Nothing is presumed: no answer is picked and no rent field shows until one is.
    expect(screen.queryByLabelText(/monthly rent/i)).toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: /renting/i }));
    expect(screen.getByLabelText(/monthly rent/i)).toBeDefined();
    expect(screen.queryByLabelText(/what your home is worth/i)).toBeNull();

    fireEvent.click(screen.getByRole("radio", { name: /paying a mortgage/i }));
    expect(screen.getByLabelText(/monthly mortgage payment/i)).toBeDefined();
    expect(screen.getByLabelText(/what your home is worth/i)).toBeDefined();
    expect(screen.getByLabelText(/mortgage left to pay/i)).toBeDefined();
  });

  it("walks through all four steps and finishes", async () => {
    render(<OnboardingRoute />);
    typeInto(/yearly salary before tax/i, "45000");
    chooseRegion();
    next();
    next();
    expect(stepHeading("Savings")).toBeDefined();
    expect(screen.getByLabelText(/cash and isa savings/i)).toBeDefined();
    expect(screen.getByLabelText(/^pension pot/i)).toBeDefined();
    expect(screen.getByLabelText(/owed on credit cards and loans/i)).toBeDefined();
    next();
    expect(stepHeading("Your Flump")).toBeDefined();
    clickFinish();

    await waitFor(() => {
      expect(mockUpdateProfile).toHaveBeenCalledWith(
        expect.objectContaining({ enabledPages: expect.any(Array) }),
      );
      expect(mockUpdateProfile).toHaveBeenLastCalledWith(
        { onboardingCompleted: true },
        { reload: false },
      );
      expect(mockNavigate).toHaveBeenCalledWith("/");
    });
    expect(mockNotify).toHaveBeenCalledWith("Details saved");
  });

  it("saves an area switched off on the last step as off, on Finish and on Save and exit", async () => {
    const { unmount } = render(<OnboardingRoute />);
    switchDebtOffOnReview();
    clickFinish();
    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith("/"));
    const saved = mockUpdateProfile.mock.calls[0][0];
    expect(saved.enabledPages).toContain("pension");
    expect(saved.enabledPages).not.toContain("debt");
    expect(saved.dashboardWidgets).not.toContain("debt");
    unmount();

    mockUpdateProfile.mockClear();
    render(<OnboardingRoute />);
    switchDebtOffOnReview();
    fireEvent.click(screen.getByRole("button", { name: "Save and exit" }));
    await waitFor(() => expect(mockUpdateProfile).toHaveBeenCalled());
    expect(mockUpdateProfile.mock.calls[0][0].enabledPages).not.toContain("debt");
  });

  it("allows navigating back between steps and jumping to a step", () => {
    render(<OnboardingRoute />);
    next();
    expect(stepHeading(/housing/i)).toBeDefined();
    back();
    expect(stepHeading("Income")).toBeDefined();
    fireEvent.click(
      within(screen.getByRole("list", { name: /setup progress/i })).getByRole("button", {
        name: /savings/i,
      }),
    );
    expect(stepHeading("Savings")).toBeDefined();
  });

  it("hydrates a pre-loaded seed from tools and allows launching with it", async () => {
    persistOnboardingSeed({
      annualIncome: 75_000,
      pensionContributionPct: 7,
      initialCashSavings: 18_000,
      initialInvestments: 25_000,
      inferredModules: ["accounts", "budget", "pension", "savings"],
      timestamp: Date.now(),
    });

    render(<OnboardingRoute />);

    expect(screen.getByTestId("seed-banner").textContent).toMatch(
      /we have filled in your £75,000 salary/i,
    );
    chooseRegion("SCOTLAND");
    fireEvent.click(screen.getByRole("button", { name: /finish with these figures/i }));

    await waitFor(() => {
      expect(mockUpdateProfile).toHaveBeenCalled();
      expect(mockNavigate).toHaveBeenCalledWith("/");
    });
  });

  it("reads a salary-less demo seed: remembers choices, leaves salary empty, Finish disabled", () => {
    persistOnboardingSeed({
      mode: "WEALTH",
      inferredStage: "STAGE_2_BUFFER_BUILD",
      inferredModules: ["accounts", "budget"],
      timestamp: Date.now(),
    });
    render(<OnboardingRoute />);
    expect(screen.getByText(/we kept your choices from the sample data/i)).toBeDefined();
    expect((screen.getByLabelText(/yearly salary before tax/i) as HTMLInputElement).value).toBe("");
    goToReview();
    expect(finishButton().disabled).toBe(true);
    const hint = screen.getByTestId("finish-income-hint");
    expect(hint.getAttribute("role")).toBe("status");
    expect(finishButton().getAttribute("aria-describedby")).toBe(hint.id);
  });

  it("seed banner launch button explains why it is disabled until income is entered", () => {
    persistOnboardingSeed({ initialCashSavings: 2000, timestamp: Date.now() });
    render(<OnboardingRoute />);
    const btn = screen.getByRole("button", { name: /finish with these figures/i });
    expect((btn as HTMLButtonElement).disabled).toBe(true);
    const hint = screen.getByTestId("seed-income-hint");
    expect(btn.getAttribute("aria-describedby")).toBe(hint.id);
  });

  it("net-income mode enables Finish once monthly take-home is entered", () => {
    render(<OnboardingRoute />);
    fireEvent.click(screen.getByRole("radio", { name: /^take-home pay/i }));
    typeInto(/monthly take-home pay/i, "3000");
    chooseRegion("WALES");
    goToReview();
    expect(finishButton().disabled).toBe(false);
    expect(screen.queryByTestId("finish-income-hint")).toBeNull();
  });

  it("leaves birth year unset for a fractional or out-of-range age instead of failing the save", async () => {
    render(<OnboardingRoute />);
    typeInto(/yearly salary before tax/i, "45000");
    chooseRegion();
    typeInto(/your age/i, "32.5");
    goToReview();
    clickFinish();
    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith("/"));
    expect(mockUpdateProfile.mock.calls[0][0].birthYear).toBeUndefined();
  });

  it("keeps Finish disabled until a tax region is chosen (D-4-C) and says why", () => {
    render(<OnboardingRoute />);
    typeInto(/yearly salary before tax/i, "45000");
    goToReview();
    expect(finishButton().disabled).toBe(true);
    expect(screen.getByTestId("finish-income-hint").textContent).toMatch(/where you pay tax/i);
    fireEvent.click(screen.getByRole("button", { name: "Edit Income" }));
    chooseRegion("NORTHERN_IRELAND");
    goToReview();
    expect(finishButton().disabled).toBe(false);
  });

  it("uses Scottish income-tax bands for the live take-home when Scotland is chosen (D06)", () => {
    render(<OnboardingRoute />);
    typeInto(/yearly salary before tax/i, "50000");
    expect(screen.getByTestId("onboarding-take-home-assumption").textContent).toMatch(
      /uses england, wales and northern ireland/i,
    );
    chooseRegion("ENGLAND");
    expect(screen.queryByTestId("onboarding-take-home-assumption")).toBeNull();
    const england = screen.getByTestId("onboarding-take-home").textContent;
    chooseRegion("SCOTLAND");
    const scotland = screen.getByTestId("onboarding-take-home").textContent;
    expect(england).not.toBe(scotland);
    expect(screen.getByTestId("onboarding-take-home").getAttribute("data-figure")).toBe(
      "takeHome.monthly",
    );
  });

  it("shows Not set rather than £0 before any income is entered", () => {
    render(<OnboardingRoute />);
    expect(screen.getByTestId("onboarding-take-home").textContent).toBe("Not set");
  });

  it("shows an alert and does not navigate when saving the profile fails", async () => {
    mockUpdateProfile.mockRejectedValueOnce(new Error("503"));
    fillAndFinish();
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toMatch(/could not save your details/i);
    expect(mockNavigate).not.toHaveBeenCalled();
    expect(mockNotify).not.toHaveBeenCalled();
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it("shows an alert and does not navigate when seeding fails, and a retry can then succeed", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 503 }));
    globalThis.fetch = fetchMock;
    fillAndFinish();
    expect((await screen.findByRole("alert")).textContent).toMatch(/saved some of your details/i);
    expect(mockNavigate).not.toHaveBeenCalled();
    expect(mockUpdateProfile).not.toHaveBeenCalledWith({ onboardingCompleted: true });
    expect(mockUpdateProfile).not.toHaveBeenCalledWith(
      expect.objectContaining({ onboardingCompleted: true }),
    );

    fetchMock.mockImplementation(okFetch);
    clickFinish();
    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith("/"));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("retries only failed seed jobs after a partial success", async () => {
    let entriesOk = false;
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockImplementation(async (url: RequestInfo | URL, init?: RequestInit) => {
        if (String(url).endsWith("/budget-entries") && init?.method === "POST" && !entriesOk) {
          return new Response(null, { status: 503 });
        }
        return okFetch(url, init);
      });
    globalThis.fetch = fetchMock;
    fillAndFinish();
    await screen.findByRole("alert");
    expect(mockNavigate).not.toHaveBeenCalled();
    const accountCalls = () => posts(fetchMock, "/accounts").length;
    const accountsFirst = accountCalls();
    expect(accountsFirst).toBeGreaterThan(0);

    entriesOk = true;
    clickFinish();
    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith("/"));
    expect(accountCalls()).toBe(accountsFirst);
    expect(mockUpdateProfile).toHaveBeenLastCalledWith(
      { onboardingCompleted: true },
      { reload: false },
    );
  });

  it("skips accounts and budget entries that already exist on the backend", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockImplementation(async (url: RequestInfo | URL, init?: RequestInit) => {
        if (init?.method === "POST") {
          return okFetch(url, init);
        }
        if (String(url).endsWith("/accounts")) {
          return jsonResponse([
            { ...accountWithDetailsFixture, name: "Cash and emergency savings" },
            { ...accountWithDetailsFixture, name: "Unrelated" },
          ]);
        }
        return jsonResponse([{ ...budgetEntryFixture, name: "Monthly Take-Home Income" }]);
      });
    globalThis.fetch = fetchMock;
    fillAndFinish();
    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith("/"));
    const created = (suffix: string) => sentBodies(posts(fetchMock, suffix));
    expect(created("/accounts").map(nameOf)).not.toContain("Cash and emergency savings");
    expect(created("/budget-entries").map(nameOf)).not.toContain("Monthly Take-Home Income");
  });

  it("creates everything when nothing exists yet", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(okFetch);
    globalThis.fetch = fetchMock;
    fillAndFinish();
    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith("/"));
    const names = posts(fetchMock, "/accounts").map(([, init]) =>
      nameOf(JSON.parse(String(init?.body))),
    );
    expect(names).toContain("Cash and emergency savings");
  });

  it("does not seed or complete onboarding when the existing-records lookup fails", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockImplementation(async (url: RequestInfo | URL, init?: RequestInit) =>
        init?.method === "POST" ? okFetch(url, init) : new Response(null, { status: 503 }),
      );
    globalThis.fetch = fetchMock;
    fillAndFinish();
    expect((await screen.findByRole("alert")).textContent).toMatch(/saved some of your details/i);
    expect(posts(fetchMock, "/accounts")).toHaveLength(0);
    expect(posts(fetchMock, "/budget-entries")).toHaveLength(0);
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it("treats a non-array lookup response as a failure instead of guessing", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockImplementation(async (url: RequestInfo | URL, init?: RequestInit) =>
        init?.method === "POST" ? okFetch(url, init) : new Response("{}", { status: 200 }),
      );
    globalThis.fetch = fetchMock;
    fillAndFinish();
    await screen.findByRole("alert");
    expect(posts(fetchMock, "/accounts")).toHaveLength(0);
  });

  it("starts with every numeric field empty and shows examples as placeholders", () => {
    render(<OnboardingRoute />);
    const age = screen.getByLabelText(/your age/i) as HTMLInputElement;
    const salary = screen.getByLabelText(/yearly salary before tax/i) as HTMLInputElement;
    expect(age.value).toBe("");
    expect(salary.value).toBe("");
    expect(age.placeholder).toMatch(/^For example, /);
    expect(salary.placeholder).toMatch(/^For example, /);
    next();
    fireEvent.click(screen.getByRole("radio", { name: /renting/i }));
    expect((screen.getByLabelText(/monthly rent/i) as HTMLInputElement).value).toBe("");
    next();
    for (const label of [
      /cash and isa savings/i,
      /^pension pot/i,
      /pension contribution/i,
      /owed on credit cards and loans/i,
    ]) {
      const input = screen.getByLabelText(label) as HTMLInputElement;
      expect(input.value).toBe("");
      expect(input.placeholder).toMatch(/^For example, /);
    }
  });

  it("keeps Finish disabled until income is entered", () => {
    render(<OnboardingRoute />);
    goToReview();
    expect(finishButton().disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Edit Income" }));
    typeInto(/yearly salary before tax/i, "45000");
    chooseRegion();
    goToReview();
    expect(finishButton().disabled).toBe(false);
  });

  it("creates no cash or pension accounts when those fields are left empty", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(okFetch);
    globalThis.fetch = fetchMock;
    fillAndFinish({});
    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith("/"));
    expect(posts(fetchMock, "/accounts")).toHaveLength(0);
    const profile = mockUpdateProfile.mock.calls[0][0];
    expect(profile.pensionPercent).toBeUndefined();
    expect(profile.birthYear).toBeUndefined();
  });

  describe("skip this step", () => {
    it("moving on from income keeps what was typed and blocks Finish until a region is chosen", () => {
      render(<OnboardingRoute />);
      typeInto(/yearly salary before tax/i, "45000");
      next();
      expect(stepHeading(/housing/i)).toBeDefined();
      skip();
      expect(stepHeading("Savings")).toBeDefined();
      skip();
      expect(stepHeading("Your Flump")).toBeDefined();
      expect(finishButton().disabled).toBe(true);
      const hint = screen.getByTestId("finish-income-hint");
      expect(hint.textContent).toMatch(/choose where you pay tax/i);
      expect(finishButton().getAttribute("aria-describedby")).toBe(hint.id);
      fireEvent.click(screen.getByRole("button", { name: /^Go to Income$/ }));
      expect(stepHeading("Income")).toBeDefined();
      // Skipping never erases what was typed.
      expect(
        (screen.getByLabelText(/yearly salary before tax/i) as HTMLInputElement).value,
      ).toMatch(/45,?000/);
    });

    it("skipping housing keeps what was typed and still allows Finish", async () => {
      render(<OnboardingRoute />);
      typeInto(/yearly salary before tax/i, "45000");
      chooseRegion();
      next();
      fireEvent.click(screen.getByRole("radio", { name: /renting/i }));
      typeInto(/monthly rent/i, "900");
      skip();
      skip();
      fireEvent.click(screen.getByRole("button", { name: "Edit Housing" }));
      expect((screen.getByLabelText(/monthly rent/i) as HTMLInputElement).value).toBe("900");
      skip();
      skip();
      clickFinish();
      await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith("/"));
      expect(mockUpdateProfile.mock.calls[0][0].monthlyHousingCost).toBe(900);
    });

    it("skipping savings and debt creates no accounts", async () => {
      const fetchMock = vi.fn<typeof fetch>().mockImplementation(okFetch);
      globalThis.fetch = fetchMock;
      render(<OnboardingRoute />);
      typeInto(/yearly salary before tax/i, "45000");
      chooseRegion();
      next();
      next();
      skip();
      clickFinish();
      await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith("/"));
      expect(posts(fetchMock, "/accounts")).toHaveLength(0);
    });

    it("has no bank step: savings leads straight to the review and nothing mentions a bank", () => {
      const { container } = render(<OnboardingRoute />);
      next();
      next();
      next();
      expect(stepHeading("Your Flump")).toBeDefined();
      expect(container.textContent).not.toMatch(/bank/i);
      expect(globalThis.fetch).not.toHaveBeenCalled();
    });
  });

  describe("review", () => {
    it("is titled as a review and claims no server save", () => {
      render(<OnboardingRoute />);
      typeInto(/yearly salary before tax/i, "45000");
      chooseRegion();
      goToReview();
      expect(screen.getByRole("heading", { name: "Your Flump" })).toBeDefined();
      expect(screen.queryByTestId("onboarding-saved-note")).toBeNull();
    });

    it("lists the areas picked, and those an answer switched on", () => {
      render(<OnboardingRoute />);
      fireEvent.click(screen.getByRole("radio", { name: /self-employed/i }));
      goToReview();
      expect(screen.getAllByRole("switch").map((el) => el.id)).toEqual([
        "review-switch-debt",
        "review-switch-pension",
        "review-switch-tax",
        "review-switch-invoicing",
      ]);
    });
  });

  // Consumer half of the web-to-backend contract pair (E23 P0-3). These literals are duplicated in
  // apps/backend/test/contract/web-payloads.ts (web cannot import it: its tsconfig project does not
  // include backend files), which the backend replays against a real Postgres-backed app. Keep the
  // two in sync by hand until shared zod schemas land in E21.
  it("sends the exact onboarding payloads the backend contract test replays", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(okFetch);
    globalThis.fetch = fetchMock;
    render(<OnboardingRoute />);
    typeInto(/yearly salary before tax/i, "45000");
    chooseRegion("SCOTLAND");
    typeInto(/your age/i, "32");
    fireEvent.change(screen.getByLabelText(/student loan plan/i), { target: { value: "PLAN_2" } });
    next();
    fireEvent.click(screen.getByRole("radio", { name: /paying a mortgage/i }));
    typeInto(/monthly mortgage payment/i, "900");
    typeInto(/what your home is worth/i, "300000");
    typeInto(/mortgage left to pay/i, "200000");
    typeInto(/other monthly spending/i, "700");
    next();
    typeInto(/cash and isa savings/i, "5000");
    typeInto(/^pension pot/i, "15000");
    typeInto(/pension contribution/i, "5");
    typeInto(/owed on credit cards and loans/i, "2000");
    next();
    clickFinish();
    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith("/"));

    const body = (suffix: string) => sentBodies(posts(fetchMock, suffix));
    expect(body("/accounts")).toEqual([
      { name: "Cash and emergency savings", type: "Saving", balance: 5000, isCurrent: true },
      { name: "Workplace and personal pension", type: "Pension", balance: 15_000, isCurrent: true },
      { name: "Cards and loans", type: "Credit Card", balance: 2000, isCurrent: true },
    ]);
    // The mortgage and its home: one call, through the onboarding route action (system audit
    // slice 4), as ONBOARDING_MORTGAGE_WITH_PROPERTY in web-payloads.ts.
    expect(body("/app/onboarding/mortgage-with-property")).toEqual([
      {
        key: expect.any(String),
        payload: {
          mortgage: {
            name: "Residential Mortgage",
            accountSubtype: "residential_mortgage",
            balance: 200_000,
            isCurrent: true,
          },
          property: { name: "Home (your estimate)", balance: 300_000 },
        },
      },
    ]);
    expect(body("/budget-entries")).toEqual([
      {
        name: "Monthly Take-Home Income",
        category: "income",
        amount: 2718,
        isIncome: true,
        frequency: "monthly",
      },
      // Linked to the saved housing payment: it stores no amount (audit slice 5).
      {
        name: "Mortgage Payment",
        category: "housing",
        amount: 0,
        isIncome: false,
        isEssential: true,
        frequency: "monthly",
        linkKind: "housing",
      },
      {
        name: "General living and outgoings",
        category: "living",
        amount: 700,
        isIncome: false,
        frequency: "monthly",
      },
    ]);
    // JSON round trip: undefined fields are dropped on the wire, exactly as the backend sees them.
    expect(JSON.parse(JSON.stringify(mockUpdateProfile.mock.calls[0][0]))).toEqual({
      birthYear: new Date().getFullYear() - 32,
      annualSalary: 45_000,
      // Salary mode: no typed take-home is saved; the engine works it out from the salary.
      monthlyTakeHome: null,
      employmentType: "employed",
      taxRegion: "SCOTLAND",
      studentLoanPlans: ["PLAN_2"],
      housingStatus: "mortgage",
      monthlyHousingCost: 900,
      monthlyOtherOutgoings: 700,
      hasMortgage: true,
      // No homeValue: the profile PATCH ignores it (the home is saved as a Property account).
      pensionPercent: 5,
      isSalarySacrifice: false,
      enabledPages: ["accounts", "budget", "savings", "debt", "pension", "mortgage"],
      // Accounts has no Home section card (owner, 12 Dec 2026).
      dashboardWidgets: ["budget", "savings", "debt", "pension", "mortgage"],
    });
    expect(mockUpdateProfile).toHaveBeenLastCalledWith(
      { onboardingCompleted: true },
      { reload: false },
    );
  });
});

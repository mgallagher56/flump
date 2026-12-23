import { SETUP_REASONS } from "@flump/copy/onboarding";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { RolloutFeaturesContext } from "~/hooks/useRolloutFeatures";
import { MISSING_GROSS_ERROR, MISSING_REGION_ERROR } from "../IncomeStep/IncomeStep";
import { OnboardingFlow } from "./OnboardingFlow";
import { onboardingFlowRecipe } from "./OnboardingFlow.styles";

const seedState = vi.hoisted(() => ({ showBanner: false, dismissBanner: vi.fn() }));
const updateProfile = vi.hoisted(() => vi.fn());

vi.mock("react-router", () => ({
  useNavigate: () => vi.fn(),
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => (
    <a href={to}>{children}</a>
  ),
}));
vi.mock("~/hooks/useUserProfile", () => ({ useUserProfile: () => ({ updateProfile }) }));
vi.mock("~/services/api-client", async (original) => ({
  ...(await original<object>()),
  apiFetchAll: () => Promise.reject(new Error("unavailable")),
}));
vi.mock("../../useSeedHydration", () => ({
  useSeedHydration: () => ({
    seed: seedState.showBanner ? { annualIncome: 50_000, timestamp: Date.now() } : null,
    showBanner: seedState.showBanner,
    dismissBanner: seedState.dismissBanner,
    seedHasNumbers: seedState.showBanner,
  }),
}));

/** The review's area switches, in the order shown. */
const switchIds = () => screen.getAllByRole("switch").map((el) => el.id);

const stepButton = (name: RegExp) =>
  within(screen.getByRole("list", { name: /setup progress/i })).getByRole("button", { name });
const progressItems = () =>
  within(screen.getByRole("list", { name: /setup progress/i })).getAllByRole("listitem");

describe("<OnboardingFlow />", () => {
  beforeEach(() => {
    seedState.showBanner = false;
    seedState.dismissBanner.mockReset();
  });

  it("subtracts the app shell's top padding and bottom-bar offset from its md min height, so it never scrolls", () => {
    const page = onboardingFlowRecipe().page;
    const mdMinHeight = page.split(" ").find((c) => c.startsWith("md:min-h_")) ?? "";
    expect(mdMinHeight).toContain("app-header-offset");
    expect(mdMinHeight).toContain("spacing.6");
    expect(mdMinHeight).toContain("app-bottom-bar-offset");
  });

  it("shows the action error in one alert", () => {
    render(<OnboardingFlow actionError="Something failed" />);
    expect(screen.getByRole("alert").textContent).toContain("Something failed");
  });

  it("marks the current step in the stepper and moves it on Next", () => {
    render(<OnboardingFlow />);
    const current = () =>
      screen.getByRole("list", { name: /setup progress/i }).querySelector("[aria-current='step']")
        ?.textContent ?? "";
    expect(current()).toContain("Income");
    fireEvent.click(screen.getByRole("button", { name: /^next/i }));
    expect(current()).toContain("Housing");
    // Nothing was entered, so the step is not ticked (fix 12.1).
    expect(progressItems()[0]?.getAttribute("data-state")).toBe("skipped");
  });

  it("counts each step reached by its key only, once per step", () => {
    const track = vi.fn();
    Object.assign(window, { umami: { track } });
    try {
      render(<OnboardingFlow />);
      fireEvent.click(screen.getByRole("button", { name: /^next/i }));
      expect(track.mock.calls).toEqual([
        ["setup-step", { step: "income" }],
        ["setup-step", { step: "housing" }],
      ]);
    } finally {
      Reflect.deleteProperty(window, "umami");
    }
  });

  it("jumps to a step from the stepper itself", () => {
    render(<OnboardingFlow />);
    const list = screen.getByRole("list", { name: /setup progress/i });
    fireEvent.click(within(list).getByRole("button", { name: /Step 3 of 4: Savings/ }));
    expect(list.querySelector("[aria-current='step']")?.textContent).toContain("Savings");
  });

  it("names each step in the stepper as on the step itself, and has no second row of step links", () => {
    render(<OnboardingFlow />);
    const labels = Array.from(
      screen.getByRole("list", { name: /setup progress/i }).querySelectorAll("[data-step-label]"),
    ).map((el) => el.textContent?.replace(/^Step \d of \d: /, ""));
    expect(labels).toEqual(["Income", "Housing", "Savings", "Your Flump"]);
    expect(screen.queryByRole("navigation", { name: /go to a step/i })).toBeNull();
    expect(screen.queryByRole("navigation")).toBeNull();
  });

  it("never labels a skipped or unvisited step complete", () => {
    render(<OnboardingFlow />);
    fireEvent.click(stepButton(/Step 2 of 4: Housing/));
    expect(progressItems()[0]?.getAttribute("data-state")).toBe("skipped");
    fireEvent.click(screen.getByRole("button", { name: "Skip this step" }));
    expect(progressItems()[1]?.getAttribute("data-state")).toBe("skipped");
    // Jump past savings without visiting it.
    fireEvent.click(stepButton(/Step 4 of 4: Your Flump/));
    expect(progressItems()[2]?.getAttribute("data-state")).toBe("skipped");
    expect(
      within(screen.getByRole("list", { name: /setup progress/i })).queryByText("Complete"),
    ).toBeNull();
  });

  it("says Skipped on the review for a skipped step with nothing entered", () => {
    render(<OnboardingFlow />);
    fireEvent.click(screen.getByRole("button", { name: /^next/i }));
    fireEvent.click(screen.getByRole("button", { name: "Skip this step" }));
    fireEvent.click(screen.getByRole("button", { name: "Skip this step" }));
    const review = screen.getByTestId("onboarding-finish-summary");
    expect(within(review).getAllByText("Skipped")).toHaveLength(2);
    expect(within(review).queryByText("Nothing added yet.")).toBeNull();
  });

  it("keeps entered values when a step is skipped", () => {
    render(<OnboardingFlow />);
    fireEvent.click(screen.getByRole("button", { name: /^next/i }));
    fireEvent.click(screen.getByRole("radio", { name: /renting/i }));
    fireEvent.change(screen.getByLabelText(/monthly rent/i), { target: { value: "900" } });
    fireEvent.click(screen.getByRole("button", { name: "Skip this step" }));
    fireEvent.click(stepButton(/Step 2 of 4: Housing/));
    expect((screen.getByLabelText(/monthly rent/i) as HTMLInputElement).value).toBe("900");
  });

  it("shows the take-home figure once on every step, the review included", () => {
    render(<OnboardingFlow />);
    expect(screen.getAllByTestId("onboarding-take-home")).toHaveLength(1);
    for (let i = 0; i < 3; i++) {
      fireEvent.click(screen.getByRole("button", { name: /^next/i }));
    }
    expect(screen.getByRole("heading", { name: "Your Flump" })).toBeDefined();
    expect(screen.getAllByTestId("onboarding-take-home")).toHaveLength(1);
  });

  it("marks the missing fields when the review sends the user back", () => {
    render(<OnboardingFlow />);
    fireEvent.click(stepButton(/Step 4 of 4: Your Flump/));
    fireEvent.click(screen.getByRole("button", { name: /^Go to Income$/ }));
    expect(screen.getByText(MISSING_GROSS_ERROR)).toBeDefined();
    expect(
      screen.getByText(MISSING_REGION_ERROR, { ignore: "script, style, option" }),
    ).toBeDefined();
    expect(
      screen
        .getByRole("textbox", { name: /^yearly salary before tax/i })
        .getAttribute("aria-invalid"),
    ).toBe("true");
  });

  it("does not mark missing fields on an ordinary visit to the first step", () => {
    render(<OnboardingFlow />);
    fireEvent.click(stepButton(/Step 4 of 4: Your Flump/));
    fireEvent.click(screen.getByRole("button", { name: "Edit Income" }));
    expect(screen.queryByText(MISSING_GROSS_ERROR)).toBeNull();
  });

  it("opens each new step at the top of the page with focus on its heading (P57)", () => {
    const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    render(<OnboardingFlow />);
    scrollTo.mockClear();
    fireEvent.click(stepButton(/Step 3 of 4/));
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
    expect(document.activeElement?.id).toBe("onboarding-step-savings-title");
    scrollTo.mockRestore();
  });

  it("focuses the current step heading after Review figures", () => {
    seedState.showBanner = true;
    render(<OnboardingFlow />);
    fireEvent.click(screen.getByRole("button", { name: /review figures/i }));
    expect(seedState.dismissBanner).toHaveBeenCalled();
    expect(document.activeElement?.id).toBe("onboarding-step-income-title");
  });

  it("shows the stale-rates banner when the calendar is past the latest supported tax year", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2028-06-01T12:00:00Z"));
    try {
      render(<OnboardingFlow />);
      expect(screen.getByText(/Using 2027\/28 rates/)).toBeDefined();
    } finally {
      vi.useRealTimers();
    }
  });

  it("shows the provisional-rates banner during a provisional tax year", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-06-01T12:00:00Z"));
    try {
      render(<OnboardingFlow />);
      expect(
        screen.getByText(/2027\/28 rates are provisional: announced but not yet confirmed\./)
          .textContent,
      ).toBe("2027/28 rates are provisional: announced but not yet confirmed. Figures may change.");
    } finally {
      vi.useRealTimers();
    }
  });

  it("renders a decorative aria-hidden art panel that updates across all four steps", () => {
    render(<OnboardingFlow />);
    const panel = screen.getByTestId("onboarding-art-panel");
    expect(panel.getAttribute("aria-hidden")).toBe("true");
    expect(
      panel.querySelectorAll(
        'a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])',
      ),
    ).toHaveLength(0);
    expect(panel.querySelectorAll("h1, h2, h3, h4, h5, h6")).toHaveLength(0);
    expect(panel.querySelectorAll('[data-orb-emphasis="quiet"]')).toHaveLength(3);

    const expectedSteps = [
      { step: 1, scene: "feature-pay", count: "Step 1 of 4", title: "Income" },
      { step: 2, scene: "feature-budget", count: "Step 2 of 4", title: "Housing" },
      {
        step: 3,
        scene: "feature-savings-pension",
        count: "Step 3 of 4",
        title: "Savings",
      },
      { step: 4, scene: "onboarding", count: "Step 4 of 4", title: "Your Flump" },
    ] as const;

    for (const item of expectedSteps) {
      if (item.step > 1) {
        fireEvent.click(stepButton(new RegExp(`Step ${item.step} of 4`)));
      }
      const svg = panel.querySelector('svg[data-variant="document"]');
      expect(svg?.getAttribute("data-scene")).toBe(item.scene);
      expect(panel.textContent).toContain(item.count);
      expect(panel.textContent).toContain(item.title);
    }
  });

  it("wraps setup progress in a grained card and disables step entrance under reduced motion", () => {
    document.documentElement.removeAttribute("data-motion");
    const { container, unmount } = render(<OnboardingFlow />);
    const progressCard = screen.getByTestId("onboarding-progress-card");
    expect(progressCard.getAttribute("data-grain")).toBe("standard");
    expect(within(progressCard).getByRole("list", { name: /setup progress/i })).toBeDefined();
    expect(container.querySelectorAll("[data-step-enter]").length).toBeGreaterThanOrEqual(2);
    unmount();

    document.documentElement.setAttribute("data-motion", "reduce");
    try {
      const reduced = render(<OnboardingFlow />);
      expect(reduced.container.querySelectorAll("[data-step-enter]")).toHaveLength(0);
      reduced.unmount();
    } finally {
      document.documentElement.removeAttribute("data-motion");
    }

    const originalMatchMedia = window.matchMedia;
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query === "(prefers-reduced-motion: reduce)",
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
    try {
      const systemReduced = render(<OnboardingFlow />);
      expect(systemReduced.container.querySelectorAll("[data-step-enter]")).toHaveLength(0);
      systemReduced.unmount();
    } finally {
      window.matchMedia = originalMatchMedia;
    }
  });

  it("keeps the header h1 above the step h2 and the art picture out of the orbs' clipping layer", () => {
    render(<OnboardingFlow />);
    const h1 = screen.getByRole("heading", { level: 1, name: "Set up Flump" });
    const h2 = screen.getByRole("heading", { level: 2, name: "Income" });
    expect(screen.getAllByRole("heading", { level: 1 })).toEqual([h1]);
    expect(Boolean(h1.compareDocumentPosition(h2) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);
    // Only the orbs' layer clips (STYLE-GUIDE 8.3: a framing panel never crops the picture). The
    // computed sizes and overflow are checked in the browser by the Start story's play.
    const panel = screen.getByTestId("onboarding-art-panel");
    const orbLayer = panel.querySelector("[data-orb-emphasis]")?.parentElement;
    const picture = panel.querySelector('svg[data-variant="document"]');
    expect(orbLayer).not.toBe(panel);
    expect(picture).not.toBeNull();
    expect(orbLayer?.contains(picture as Node)).toBe(false);
  });

  it("leaves out the steps and answers for areas not open yet (early access: Pay and Budget)", () => {
    render(
      <RolloutFeaturesContext.Provider value={["pay", "budget"]}>
        <OnboardingFlow savedProfile={{ housingStatus: "mortgage", monthlyHousingCost: 900 }} />
      </RolloutFeaturesContext.Provider>,
    );
    const labels = Array.from(
      screen.getByRole("list", { name: /setup progress/i }).querySelectorAll("[data-step-label]"),
    ).map((el) => el.textContent?.replace(/^Step \d of \d: /, ""));
    expect(labels).toEqual(["Income", "Housing", "Your Flump"]);
    fireEvent.click(stepButton(/Step 2 of 3: Housing/));
    // Budget's answers stay; the home's value and the mortgage wait for Mortgage.
    expect(screen.getByLabelText("Monthly mortgage payment")).toBeDefined();
    expect(screen.queryByLabelText("What your home is worth")).toBeNull();
    expect(screen.queryByLabelText("Mortgage left to pay")).toBeNull();
    fireEvent.click(stepButton(/Step 3 of 3: Your Flump/));
    const review = screen.getByTestId("onboarding-finish-summary");
    expect(within(review).queryByRole("heading", { name: "Savings" })).toBeNull();
    expect(within(review).queryByText("What your home is worth")).toBeNull();
    fireEvent.click(within(review).getByRole("button", { name: /Edit Housing/ }));
    expect(screen.getByLabelText("Monthly mortgage payment")).toBeDefined();
  });

  it("asks for a pension pot and what is owed only if that area was picked", () => {
    const { unmount } = render(
      <OnboardingFlow
        savedProfile={{ country: "GB", introsSeen: ["tour"], enabledPages: ["accounts", "debt"] }}
      />,
    );
    fireEvent.click(stepButton(/Step 3 of 4: Savings/));
    expect(screen.getByLabelText(/Owed on credit cards and loans/)).toBeDefined();
    expect(screen.queryByLabelText("Pension pot")).toBeNull();
    expect(screen.getByLabelText(/Your pension contribution/)).toBeDefined();
    unmount();
    render(<OnboardingFlow savedProfile={{ country: "GB", introsSeen: ["tour"] }} />);
    fireEvent.click(stepButton(/Step 3 of 4: Savings/));
    expect(screen.queryByLabelText(/Owed on credit cards and loans/)).toBeNull();
  });

  it("keeps a figure's box while it is cleared, though its area was not picked", () => {
    render(
      <OnboardingFlow
        savedProfile={{ country: "GB", introsSeen: ["tour"], enabledPages: ["accounts", "debt"] }}
      />,
    );
    fireEvent.click(stepButton(/Step 3 of 4: Savings/));
    const box = screen.getByLabelText(/Owed on credit cards and loans/);
    fireEvent.change(box, { target: { value: "500" } });
    fireEvent.change(box, { target: { value: "" } });
    expect(screen.getByLabelText(/Owed on credit cards and loans/)).toBeDefined();
  });

  it("has no Savings step when nothing on it is asked", () => {
    render(
      <RolloutFeaturesContext.Provider value={["pay", "budget", "debt"]}>
        <OnboardingFlow savedProfile={{ country: "GB", introsSeen: ["tour"] }} />
      </RolloutFeaturesContext.Provider>,
    );
    expect(screen.queryByRole("button", { name: /Savings/ })).toBeNull();
    expect(stepButton(/Step 3 of 3: Your Flump/)).toBeDefined();
  });

  it("the review lists the areas picked and answered, and keeps one switched off", () => {
    render(
      <OnboardingFlow
        savedProfile={{
          country: "GB",
          introsSeen: ["tour"],
          enabledPages: ["accounts", "debt"],
          housingStatus: "mortgage",
        }}
      />,
    );
    fireEvent.click(stepButton(/Step 4 of 4: Your Flump/));
    expect(switchIds()).toEqual(["review-switch-debt", "review-switch-mortgage"]);
    fireEvent.click(screen.getByTestId("review-switch-debt"));
    fireEvent.click(screen.getByRole("button", { name: /Edit Housing/ }));
    fireEvent.click(stepButton(/Step 4 of 4: Your Flump/));
    expect(switchIds()).toEqual(["review-switch-debt", "review-switch-mortgage"]);
    expect(screen.getByTestId<HTMLInputElement>("review-switch-debt").checked).toBe(false);
    expect(screen.getByTestId<HTMLInputElement>("review-switch-mortgage").checked).toBe(true);
  });

  it("the review lists an area turned on elsewhere while set-up is open", () => {
    const profile = { country: "GB", introsSeen: ["tour"], enabledPages: ["accounts", "debt"] };
    const { rerender } = render(<OnboardingFlow savedProfile={profile} />);
    rerender(
      <OnboardingFlow
        savedProfile={{ ...profile, enabledPages: [...profile.enabledPages, "pension"] }}
      />,
    );
    fireEvent.click(stepButton(/Step 4 of 4: Your Flump/));
    expect(switchIds()).toEqual(["review-switch-debt", "review-switch-pension"]);
  });

  describe("after a Finish that did not save everything", () => {
    const profile = {
      country: "GB",
      introsSeen: ["tour"],
      enabledPages: ["accounts"],
      monthlyTakeHome: 2900,
      taxRegion: "SCOTLAND" as const,
      housingStatus: "mortgage" as const,
      monthlyHousingCost: 950,
      monthlyOtherOutgoings: 600,
    };
    const withMortgageOn = { ...profile, enabledPages: ["accounts", "mortgage"] };
    const finishThenReload = async () => {
      const { rerender } = render(<OnboardingFlow savedProfile={profile} />);
      fireEvent.click(stepButton(/Step 4 of 4: Your Flump/));
      for (const button of screen.getAllByRole("button", { name: "Finish and open Home" })) {
        fireEvent.click(button);
      }
      rerender(<OnboardingFlow savedProfile={withMortgageOn} />);
      await screen.findByTestId("onboarding-finish-error");
    };

    it("an area on for an answer is still put down to the answer once the profile is saved", async () => {
      updateProfile.mockResolvedValue({});
      await finishThenReload();
      expect(screen.getByText(SETUP_REASONS.mortgage)).toBeDefined();
      expect(screen.queryByText(SETUP_REASONS.picked)).toBeNull();
    });

    it("an area found on when nothing was saved was turned on elsewhere, so it is a pick", async () => {
      updateProfile.mockRejectedValue(new Error("conflict"));
      await finishThenReload();
      expect(await screen.findByText(SETUP_REASONS.picked)).toBeDefined();
    });
  });
});

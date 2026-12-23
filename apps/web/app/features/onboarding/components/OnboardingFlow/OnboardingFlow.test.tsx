import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { RolloutFeaturesContext } from "~/hooks/useRolloutFeatures";
import { MISSING_GROSS_ERROR, MISSING_REGION_ERROR } from "../IncomeStep/IncomeStep";
import { OnboardingFlow } from "./OnboardingFlow";
import { onboardingFlowRecipe } from "./OnboardingFlow.styles";

const seedState = vi.hoisted(() => ({ showBanner: false, dismissBanner: vi.fn() }));

vi.mock("react-router", () => ({
  useNavigate: () => vi.fn(),
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => (
    <a href={to}>{children}</a>
  ),
}));
vi.mock("~/hooks/useUserProfile", () => ({ useUserProfile: () => ({ updateProfile: vi.fn() }) }));
vi.mock("../../useSeedHydration", () => ({
  useSeedHydration: () => ({
    seed: seedState.showBanner ? { annualIncome: 50_000, timestamp: Date.now() } : null,
    showBanner: seedState.showBanner,
    dismissBanner: seedState.dismissBanner,
    seedHasNumbers: seedState.showBanner,
  }),
}));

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
    expect(current()).toContain("You and income");
    fireEvent.click(screen.getByRole("button", { name: /^next/i }));
    expect(current()).toContain("Housing and spending");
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
    expect(labels).toEqual([
      "You and income",
      "Housing and spending",
      "Savings and debt",
      "Review",
    ]);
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
    fireEvent.click(stepButton(/Step 4 of 4: Review/));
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
    expect(screen.getByRole("heading", { name: "Review what will be saved" })).toBeDefined();
    expect(screen.getAllByTestId("onboarding-take-home")).toHaveLength(1);
  });

  it("marks the missing fields when the review sends the user back", () => {
    render(<OnboardingFlow />);
    fireEvent.click(stepButton(/Step 4 of 4: Review/));
    fireEvent.click(screen.getByRole("button", { name: /^Edit you and income$/ }));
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
    fireEvent.click(stepButton(/Step 4 of 4: Review/));
    fireEvent.click(screen.getByRole("button", { name: "Edit You and income" }));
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
      { step: 1, scene: "feature-pay", count: "Step 1 of 4", title: "You and income" },
      { step: 2, scene: "feature-budget", count: "Step 2 of 4", title: "Housing and spending" },
      {
        step: 3,
        scene: "feature-savings-pension",
        count: "Step 3 of 4",
        title: "Savings and debt",
      },
      { step: 4, scene: "onboarding", count: "Step 4 of 4", title: "Review" },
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
    const h2 = screen.getByRole("heading", { level: 2, name: "You and income" });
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
    expect(labels).toEqual(["You and income", "Housing and spending", "Review"]);
    fireEvent.click(stepButton(/Step 2 of 3: Housing/));
    // Budget's answers stay; the home's value and the mortgage wait for Mortgage.
    expect(screen.getByLabelText("Monthly mortgage payment")).toBeDefined();
    expect(screen.queryByLabelText("What your home is worth")).toBeNull();
    expect(screen.queryByLabelText("Mortgage left to pay")).toBeNull();
    fireEvent.click(stepButton(/Step 3 of 3: Review/));
    const review = screen.getByTestId("onboarding-finish-summary");
    expect(within(review).queryByRole("heading", { name: "Savings and debt" })).toBeNull();
    expect(within(review).queryByText("What your home is worth")).toBeNull();
    fireEvent.click(within(review).getByRole("button", { name: /Edit Housing/ }));
    expect(screen.getByLabelText("Monthly mortgage payment")).toBeDefined();
  });

  it("offers no budget wizard on the review while Budget is not open", () => {
    render(
      <RolloutFeaturesContext.Provider value={["pay"]}>
        <OnboardingFlow />
      </RolloutFeaturesContext.Provider>,
    );
    fireEvent.click(stepButton(/Step 2 of 2: Review/));
    const review = screen.getByTestId("onboarding-finish-summary");
    expect(within(review).queryByRole("heading", { name: "Housing" })).toBeNull();
    expect(screen.queryByRole("button", { name: /common budget items/ })).toBeNull();
  });
});

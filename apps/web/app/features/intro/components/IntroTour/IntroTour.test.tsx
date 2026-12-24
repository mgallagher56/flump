import { SETUP_PICK_KEYS } from "@flump/api-contract";
import type { SetupPickKey } from "@flump/api-contract";
import { SETUP_QUESTION } from "@flump/copy/onboarding";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { OutsideUk } from "~/testUtils/outsideUk";
import { IntroTour, tourScreens } from "./IntroTour";
import { introTourRecipe } from "./IntroTour.styles";

const renderTour = (props: Partial<Parameters<typeof IntroTour>[0]> = {}) => {
  const onFinish = vi.fn();
  const onGoStraightTo = vi.fn();
  render(
    <IntroTour
      features={null}
      offered={SETUP_PICK_KEYS}
      onFinish={onFinish}
      onGoStraightTo={onGoStraightTo}
      {...props}
    />,
  );
  return { onFinish, onGoStraightTo };
};

const next = () => fireEvent.click(screen.getByTestId("intro-tour-next"));
const pick = (key: SetupPickKey) => fireEvent.click(screen.getByTestId(`setup-pick-${key}`));
const counter = () => screen.getByTestId("intro-tour-counter").textContent;
const heading = () => screen.getByRole("heading", { level: 1 }).textContent;

describe("tourScreens", () => {
  it("is the welcome, the question while it offers anything, then the areas", () => {
    expect(tourScreens(["debt"], ["budget", "debt"]).map((s) => s.kind)).toEqual([
      "welcome",
      "question",
      "area",
      "area",
    ]);
    expect(tourScreens([], ["budget"]).map((s) => s.kind)).toEqual(["welcome", "area"]);
  });
});

describe("<IntroTour />", () => {
  it("welcomes, then asks the question with nothing ticked", () => {
    renderTour();
    expect(heading()).toBe("Welcome to Flump");
    expect(counter()).toContain("Step 1 of 3");
    expect(screen.queryByTestId("intro-tour-back")).toBeNull();
    next();
    expect(heading()).toBe(SETUP_QUESTION.heading);
    expect(document.activeElement).toBe(screen.getByRole("heading", { level: 1 }));
    expect(screen.getAllByRole("checkbox", { checked: false })).toHaveLength(
      SETUP_PICK_KEYS.length,
    );
  });

  it("shows Budget, then the areas picked that have a screen", () => {
    const { onFinish } = renderTour({ initialScreen: 1 });
    pick("pension");
    pick("debt");
    pick("mortgage");
    expect(counter()).toContain("Step 2 of 5");
    const seen: Array<string | null> = [];
    for (let i = 0; i < 3; i += 1) {
      next();
      seen.push(heading());
    }
    expect(seen).toEqual([
      "What your month adds up to",
      "Choose what to pay off first",
      "Check retirement against your own target",
    ]);
    expect(screen.queryByTestId("intro-tour-skip")).toBeNull();
    next();
    expect(onFinish).toHaveBeenCalledWith(["pension", "debt", "mortgage"], []);
  });

  it("keeps the picks on Back, and unticking takes one off", () => {
    const { onFinish } = renderTour({ initialScreen: 1 });
    pick("debt");
    pick("mortgage");
    next();
    fireEvent.click(screen.getByTestId("intro-tour-back"));
    pick("debt");
    fireEvent.click(screen.getByTestId("intro-tour-skip"));
    expect(onFinish).toHaveBeenCalledWith(["mortgage"], []);
  });

  it("offers a way straight in to Group expenses only when it is the one pick", () => {
    const { onFinish, onGoStraightTo } = renderTour({ initialScreen: 1 });
    pick("splitCosts");
    fireEvent.click(screen.getByRole("button", { name: "Go straight to Group expenses" }));
    expect(onGoStraightTo).toHaveBeenCalledWith("splitCosts", ["splitCosts"], []);
    pick("debt");
    expect(screen.queryByTestId("setup-straight-in")).toBeNull();
    pick("debt");
    fireEvent.click(screen.getByRole("button", { name: SETUP_QUESTION.figuresFirst }));
    expect(heading()).toBe("What your month adds up to");
    expect(onFinish).not.toHaveBeenCalled();
  });

  it("starts with what is switched on already ticked", () => {
    renderTour({ initialScreen: 1, initialPicks: ["splitCosts"] });
    expect(screen.getByRole<HTMLInputElement>("checkbox", { checked: true }).id).toBe(
      "setup-pick-splitCosts",
    );
  });

  it("with no tour screen open, the question is the last screen and can still be skipped", () => {
    const { onFinish } = renderTour({ initialScreen: 1, features: [] });
    expect(counter()).toContain("Step 2 of 2");
    expect(screen.getByTestId("intro-tour-skip")).toBeDefined();
    next();
    expect(onFinish).toHaveBeenCalledWith([], []);
  });

  it("shows a refused save above the buttons", () => {
    renderTour({ initialScreen: 2, error: "We could not save that change." });
    expect(screen.getByRole("alert").textContent).toContain("We could not save that change.");
  });
});

describe("tour styles", () => {
  it("fills the current step dot with chart.primary, the graphic fill token, not the button fill", () => {
    expect(JSON.stringify(introTourRecipe.raw().dot)).toContain(
      `"&[data-current]":{"width":"6","backgroundColor":"chart.primary"}`,
    );
  });
});

describe("<IntroTour /> outside the UK", () => {
  it("says nothing of UK tax, pensions or ISAs", () => {
    const { container } = render(
      <IntroTour
        features={null}
        offered={["debt", "mortgage", "selfEmployed"]}
        onFinish={vi.fn()}
        onGoStraightTo={vi.fn()}
      />,
      { wrapper: OutsideUk },
    );
    const uk = /student loan|ISA|National Insurance|Self Assessment|landlord/;
    for (let i = 0; i < 2; i += 1) {
      next();
      expect(container.textContent).not.toMatch(uk);
    }
  });
});

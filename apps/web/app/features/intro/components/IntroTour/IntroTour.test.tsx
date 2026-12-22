import { SECTION_SWITCH_KEYS, TOUR_AREA_KEYS } from "@flump/api-contract";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { OutsideUk } from "~/testUtils/outsideUk";
import { IntroTour, tourScreens } from "./IntroTour";
import { introTourRecipe } from "./IntroTour.styles";

const renderTour = (props: Partial<Parameters<typeof IntroTour>[0]> = {}) => {
  const onSkip = vi.fn();
  const onStart = vi.fn();
  render(
    <IntroTour
      areas={TOUR_AREA_KEYS}
      onSkip={onSkip}
      onStart={onStart}
      switches={SECTION_SWITCH_KEYS}
      {...props}
    />,
  );
  return { onSkip, onStart };
};

const next = () => fireEvent.click(screen.getByTestId("intro-tour-next"));
const counter = () => screen.getByTestId("intro-tour-counter").textContent;

describe("tourScreens", () => {
  it("is the welcome, each open area, then the switches while any is open", () => {
    expect(tourScreens(["pay", "debt"], ["tax"]).map((s) => s.kind)).toEqual([
      "welcome",
      "area",
      "area",
      "switches",
    ]);
    expect(tourScreens(["pay"], []).map((s) => s.kind)).toEqual(["welcome", "area"]);
  });
});

describe("<IntroTour />", () => {
  it("welcomes with the area count and counts every screen it shows", () => {
    renderTour();
    expect(screen.getByRole("heading", { level: 1, name: "Welcome to Flump" })).toBeDefined();
    expect(screen.getByText("Five areas")).toBeDefined();
    // Welcome, five areas and the switches: seven screens.
    expect(counter()).toContain("1 of 7");
    expect(counter()).toContain("Step 1 of 7");
    expect(screen.queryByTestId("intro-tour-back")).toBeNull();
    expect(screen.getByTestId("intro-tour-next").textContent).toBe("Show me around");
  });

  it("walks the areas with Back and Next, then the switches without Skip", () => {
    renderTour();
    next();
    expect(
      screen.getByRole("heading", { level: 1, name: "Know your take-home pay" }),
    ).toBeDefined();
    expect(counter()).toContain("2 of 7");
    fireEvent.click(screen.getByTestId("intro-tour-back"));
    expect(counter()).toContain("1 of 7");
    for (let i = 0; i < 6; i += 1) {
      next();
    }
    expect(
      screen.getByRole("heading", { level: 1, name: "Switch on what you need" }),
    ).toBeDefined();
    expect(counter()).toContain("7 of 7");
    expect(screen.queryByTestId("intro-tour-skip")).toBeNull();
    expect(screen.getByTestId("intro-tour-next").textContent).toBe("Start setting up");
  });

  it("counts only the open areas, and leaves out the switches when none is open", () => {
    renderTour({ areas: ["pay", "budget"], switches: [] });
    expect(screen.getByText("Two areas")).toBeDefined();
    expect(counter()).toContain("1 of 3");
    next();
    next();
    // The last area is the last screen: it starts set-up and offers no Skip.
    expect(counter()).toContain("3 of 3");
    expect(screen.queryByTestId("intro-tour-skip")).toBeNull();
    expect(screen.getByTestId("intro-tour-next").textContent).toBe("Start setting up");
  });

  it("starts with every offered switch off, and saves each as chosen", () => {
    const { onStart } = renderTour({ initialScreen: 6 });
    for (const key of SECTION_SWITCH_KEYS) {
      expect(screen.getByTestId<HTMLInputElement>(`tour-switch-${key}`).checked).toBe(false);
    }
    fireEvent.click(screen.getByTestId("tour-switch-landlord"));
    next();
    expect(onStart).toHaveBeenCalledWith({
      tax: false,
      mortgage: false,
      landlord: true,
      invoicing: false,
    });
  });

  it("skips from any screen but the last", () => {
    const { onSkip, onStart } = renderTour({ initialScreen: 3 });
    fireEvent.click(screen.getByTestId("intro-tour-skip"));
    expect(onSkip).toHaveBeenCalledTimes(1);
    expect(onStart).not.toHaveBeenCalled();
  });

  it("shows a refused save above the buttons", () => {
    renderTour({ initialScreen: 6, error: "We could not save that change." });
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
  it("says take-home pay is typed, and names no student loan or ISA", () => {
    const { container } = render(
      <IntroTour
        areas={["pay", "savings"]}
        onSkip={vi.fn()}
        onStart={vi.fn()}
        switches={["mortgage", "invoicing"]}
      />,
      { wrapper: OutsideUk },
    );
    next();
    expect(
      screen.getByRole("heading", { level: 1, name: "Your take-home pay, ready to plan with" }),
    ).toBeDefined();
    expect(container.textContent).not.toMatch(/student loan|ISA|National Insurance/);
    next();
    expect(
      screen.getByRole("heading", { level: 1, name: "See how your savings could grow" }),
    ).toBeDefined();
    expect(container.textContent).not.toMatch(/student loan|ISA|National Insurance/);
    next();
    expect(container.textContent).not.toMatch(/Self Assessment|landlord/i);
  });
});

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { DisclosurePanel } from "./DisclosurePanel";
import { disclosurePanelRecipe } from "./DisclosurePanel.styles";

const panel = () => document.getElementById("costs");

describe("DisclosurePanel", () => {
  it("is out of the page while closed, and there while open", () => {
    const { rerender } = render(
      <DisclosurePanel id="costs" open={false}>
        Costs
      </DisclosurePanel>,
    );
    expect(panel()).toBeNull();
    rerender(
      <DisclosurePanel id="costs" open>
        Costs
      </DisclosurePanel>,
    );
    expect(panel()?.dataset.state).toBe("open");
    expect(panel()?.hasAttribute("inert")).toBe(false);
  });

  it("is still on first paint and moves from the first change", () => {
    const { rerender } = render(
      <DisclosurePanel keepMounted id="costs" open>
        Costs
      </DisclosurePanel>,
    );
    expect(panel()?.hasAttribute("data-animate")).toBe(false);
    rerender(
      <DisclosurePanel keepMounted id="costs" open={false}>
        Costs
      </DisclosurePanel>,
    );
    rerender(
      <DisclosurePanel keepMounted id="costs" open>
        Costs
      </DisclosurePanel>,
    );
    expect(panel()?.hasAttribute("data-animate")).toBe(true);
  });

  it("stays still when the caller says the change was not a press", () => {
    const { rerender } = render(
      <DisclosurePanel animate={false} id="costs" open={false}>
        Costs
      </DisclosurePanel>,
    );
    rerender(
      <DisclosurePanel animate={false} id="costs" open>
        Costs
      </DisclosurePanel>,
    );
    expect(panel()?.hasAttribute("data-animate")).toBe(false);
  });

  it("keeps closed content mounted, hidden and out of reach", () => {
    render(
      <DisclosurePanel keepMounted id="costs" open={false}>
        <button type="button">Add a cost</button>
      </DisclosurePanel>,
    );
    expect(screen.getByText("Add a cost")).toBeDefined();
    expect(screen.queryByRole("button")).toBeNull();
    expect(panel()?.hidden).toBe(true);
    expect(panel()?.hasAttribute("inert")).toBe(true);
  });

  it("holds no exit once it has been closed, so a printed page shows the content whole", () => {
    const { rerender } = render(
      <DisclosurePanel keepMounted printClosed id="costs" open>
        Costs
      </DisclosurePanel>,
    );
    rerender(
      <DisclosurePanel keepMounted printClosed id="costs" open={false}>
        Costs
      </DisclosurePanel>,
    );
    expect(panel()?.hasAttribute("data-hidden")).toBe(true);
    expect(panel()?.hasAttribute("data-animate")).toBe(false);
  });

  it("moves only while motion is allowed, with an exit of its own", () => {
    const recipe = disclosurePanelRecipe.raw();
    const { _motionSafe: motion, ...still } = recipe["&[data-animate]"] ?? {};
    expect(still).toEqual({});
    expect(motion?.animationName).toBe("discloseOpen");
    expect(motion?._closed?.animationName).toBe("discloseClose");
    expect(JSON.stringify({ ...recipe, "&[data-animate]": null })).not.toContain("animation");
  });

  it("hides closed content on screen only when it should still print", () => {
    render(
      <DisclosurePanel keepMounted printClosed id="costs" open={false}>
        Costs
      </DisclosurePanel>,
    );
    // The reset hides [hidden] even in print, so the attribute must not be used here.
    expect(panel()?.hidden).toBe(false);
    expect(panel()?.hasAttribute("data-hidden")).toBe(true);
    expect(panel()?.getAttribute("aria-hidden")).toBe("true");
  });
});

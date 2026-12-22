import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { menuContentRecipe } from "../Menu/Menu.styles";
import { popoverContentRecipe } from "../Popover/Popover.styles";
import { tooltipContentRecipe } from "../Tooltip/Tooltip.styles";
import { FloatingPanel } from "./FloatingPanel";
import { floatingPanelRecipe } from "./FloatingPanel.styles";

describe("FloatingPanel", () => {
  it("is mounted only while open", () => {
    const { rerender } = render(
      <FloatingPanel open={false} origin="topLeft">
        Links
      </FloatingPanel>,
    );
    expect(screen.queryByText("Links")).toBeNull();
    rerender(
      <FloatingPanel open origin="topLeft">
        Links
      </FloatingPanel>,
    );
    expect(screen.getByText("Links").dataset.state).toBe("open");
  });

  it("everything that floats leaves over the same time it arrives, with its own exit", () => {
    for (const recipe of [
      popoverContentRecipe,
      tooltipContentRecipe,
      menuContentRecipe,
      floatingPanelRecipe,
    ]) {
      const motion = recipe.raw()._motionSafe;
      expect(motion?.animationDuration).toBe("fast");
      expect(motion?._closed?.animationDuration).toBe("fast");
      // Presence unmounts at once when the exit has the entrance's name.
      expect(motion?._closed?.animationName).not.toBe(motion?.animationName);
    }
  });
});

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { TAX_ONLY_FIGURES } from "../../fixtures";
import { ViewAccessPreview } from "./ViewAccessPreview";

describe("<ViewAccessPreview />", () => {
  it("draws the viewer's own page under its heading, and goes back to the choices", () => {
    const onBack = vi.fn();
    const { container } = render(
      <ViewAccessPreview
        currency="GBP"
        endsOn="2027-03-25"
        figuresOn="2026-12-25"
        figures={TAX_ONLY_FIGURES}
        name="Alex"
        onBack={onBack}
      >
        <button type="button">Next</button>
      </ViewAccessPreview>,
    );
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("What they will see");
    expect(document.activeElement?.textContent).toContain("What they will see");
    expect(screen.getByText("Figures on 25 December 2026")).toBeTruthy();
    // The same component as the viewer's page.
    expect(container.querySelector("#viewed-figures")).not.toBeNull();
    expect(screen.getByRole("button", { name: "Next" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Back to your choices" }));
    expect(onBack).toHaveBeenCalledOnce();
  });
});

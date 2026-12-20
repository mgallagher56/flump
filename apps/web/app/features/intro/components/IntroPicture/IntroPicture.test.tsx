import { documentDefinitions } from "@repo/ui";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { SECTION_SWITCH_TILE } from "../../introVisuals";
import { IntroPicture } from "./IntroPicture";

describe("<IntroPicture />", () => {
  it("draws an arrow area's scene with its note under the arrow", () => {
    const { container } = render(<IntroPicture area="pay" id="picture" />);
    expect(container.querySelector('svg[data-scene="feature-pay"]')).not.toBeNull();
    const note = container.querySelector('[data-tip="arrow"]');
    expect(note?.textContent).toBe("After tax, NI, pension and student loan");
    expect(container.querySelector('[data-tip="toast"]')).toBeNull();
    expect(screen.getByTestId("picture").getAttribute("data-area-picture")).toBe("pay");
  });

  it.each([
    ["budget", "feature-budget"],
    ["pay", "feature-pay"],
    ["savings", "feature-savings-pension"],
  ] as const)(
    "points %s's arrow at the scene's key figure, not the picture as a whole",
    (area, scene) => {
      const { container } = render(<IntroPicture area={area} />);
      const focus = documentDefinitions[scene].focus;
      if (!focus) {
        throw new Error(`${scene} has no focus`);
      }
      const arrow = container.querySelector("svg[data-arrow-tip]");
      // The arrow shares the scene's grid, and its head is drawn at the focus.
      expect(arrow?.getAttribute("viewBox")).toBe(`0 0 300 ${documentDefinitions[scene].height}`);
      expect(arrow?.getAttribute("data-arrow-tip")).toBe(
        `${focus.x.toFixed(1)} ${focus.y.toFixed(1)}`,
      );
      expect(arrow?.querySelector("path")?.getAttribute("d")).toContain(`M${focus.x} ${focus.y} L`);
    },
  );

  it("lays a toast area's note over the scene's foot with the area's stamp", () => {
    const { container } = render(<IntroPicture area="debt" />);
    expect(container.querySelector('svg[data-scene="feature-debt"]')).not.toBeNull();
    expect(container.querySelector('[data-tip="toast"]')?.textContent).toBe(
      "Paid off by August 2030 (estimate)",
    );
    expect(container.querySelector('[data-tip="arrow"]')).toBeNull();
    expect(container.querySelector("svg[data-arrow-tip]")).toBeNull();
  });

  it("draws stamps alone, one for each, with no scene", () => {
    const { container } = render(
      <IntroPicture tiles={[SECTION_SWITCH_TILE.tax, SECTION_SWITCH_TILE.mortgage]} />,
    );
    expect(container.querySelector("svg[data-scene]")).toBeNull();
    expect(container.querySelector("[data-intro-tiles]")?.children).toHaveLength(2);
  });
});

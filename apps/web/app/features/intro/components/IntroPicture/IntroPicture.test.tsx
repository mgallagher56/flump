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

  it("lays a toast area's note over the scene's foot with the area's stamp", () => {
    const { container } = render(<IntroPicture area="debt" />);
    expect(container.querySelector('svg[data-scene="feature-debt"]')).not.toBeNull();
    expect(container.querySelector('[data-tip="toast"]')?.textContent).toBe(
      "Paid off by August 2030 (estimate)",
    );
    expect(container.querySelector('[data-tip="arrow"]')).toBeNull();
  });

  it("draws stamps alone, one for each, with no scene", () => {
    const { container } = render(
      <IntroPicture tiles={[SECTION_SWITCH_TILE.tax, SECTION_SWITCH_TILE.mortgage]} />,
    );
    expect(container.querySelector("svg[data-scene]")).toBeNull();
    expect(container.querySelector("[data-intro-tiles]")?.children).toHaveLength(2);
  });
});

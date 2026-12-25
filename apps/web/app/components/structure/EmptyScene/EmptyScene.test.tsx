import { render } from "@testing-library/react";
import { expect, it } from "vite-plus/test";
import { EmptyScene } from "./EmptyScene";

it("draws the scene, hidden from assistive technology", () => {
  const { container } = render(<EmptyScene area="budget" scene="feature-budget" />);
  const picture = container.querySelector("svg");
  expect(picture?.dataset.scene).toBe("feature-budget");
  expect(picture?.getAttribute("aria-hidden")).toBe("true");
});

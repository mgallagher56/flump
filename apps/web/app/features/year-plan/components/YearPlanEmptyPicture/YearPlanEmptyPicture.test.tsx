import { render } from "@testing-library/react";
import { expect, it } from "vite-plus/test";
import { YearPlanEmptyPicture } from "./YearPlanEmptyPicture";

it("draws the budget slip, hidden from assistive technology", () => {
  const { container } = render(<YearPlanEmptyPicture />);
  const picture = container.querySelector("svg");
  expect(picture?.dataset.scene).toBe("feature-budget");
  expect(picture?.getAttribute("aria-hidden")).toBe("true");
});

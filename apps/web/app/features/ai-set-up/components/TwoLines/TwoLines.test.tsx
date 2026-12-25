import { render } from "@testing-library/react";
import { expect, it } from "vite-plus/test";
import { TwoLines } from "./TwoLines";

it("draws only the lines it is given", () => {
  const { container, rerender } = render(<TwoLines line="5 accounts" title="Saved" />);
  expect(container.firstElementChild?.children).toHaveLength(2);
  rerender(<TwoLines line="5 accounts" />);
  expect(container.textContent).toBe("5 accounts");
});

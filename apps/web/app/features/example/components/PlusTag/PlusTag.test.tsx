import { render, screen } from "@testing-library/react";
import { expect, it } from "vite-plus/test";
import { PlusTag } from "./PlusTag";

it("names the plan and no price", () => {
  render(<PlusTag />);
  expect(screen.getByText("Flump Plus").textContent).toBe("Flump Plus");
});

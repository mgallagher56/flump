import { render, screen } from "@testing-library/react";
import { expect, it } from "vite-plus/test";
import { TickLine } from "./TickLine";

it("is a list item whose tick is not read out", () => {
  render(
    <ul>
      <TickLine>A spreadsheet works.</TickLine>
    </ul>,
  );
  expect(screen.getByRole("listitem").textContent).toBe("A spreadsheet works.");
  expect(screen.queryByRole("img")).toBeNull();
});

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { ClearViewFigures } from "./ClearViewFigures";

describe("<ClearViewFigures />", () => {
  it("names each figure and says what it counts", () => {
    render(
      <ClearViewFigures
        figures={[
          {
            key: "netWorth",
            label: "Net worth",
            value: "£48,600",
            isAmount: true,
            hint: "A hint.",
          },
        ]}
      />,
    );
    expect(screen.getByRole("term").textContent).toBe("Net worth");
    expect(screen.getAllByRole("definition").map(({ textContent }) => textContent)).toEqual([
      "£48,600",
      "A hint.",
    ]);
  });
});

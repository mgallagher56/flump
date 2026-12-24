import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { CountChoices } from "./CountChoices";

describe("CountChoices", () => {
  it("says what counts in words, and draws a bar only for what does", () => {
    const { container } = render(
      <CountChoices
        choices={[
          { name: "Pension", amount: 200, tone: "sky", counts: true },
          { name: "Cash", amount: 50, tone: "sage", counts: "always" },
          { name: "Student loan", amount: 100, tone: "slate", counts: false },
        ]}
        label="What counts"
      />,
    );
    expect(screen.getAllByRole("listitem").map((row) => row.textContent)).toEqual([
      "Pension Counted",
      "Cash Always counted",
      "Student loan Not counted",
    ]);
    expect(
      [...container.querySelectorAll("[data-counted]")].map((bar) => bar.getAttribute("width")),
    ).toEqual(["100%", "25%"]);
    // A picture of switches: nothing to press.
    expect(screen.queryByRole("switch")).toBeNull();
  });
});

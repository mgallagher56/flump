import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { SECTION_SWITCH_TILE } from "../../introVisuals";
import { IntroPoints } from "./IntroPoints";

describe("<IntroPoints />", () => {
  it("shows the chip, the heading at its level and each point", () => {
    render(
      <IntroPoints
        as="h1"
        chip={{ label: "Pay", tile: SECTION_SWITCH_TILE.invoicing }}
        heading="Know your take-home pay"
        points={["One", "Two"]}
      />,
    );
    expect(
      screen.getByRole("heading", { level: 1, name: "Know your take-home pay" }),
    ).toBeDefined();
    expect(screen.getByTestId("intro-chip").textContent).toBe("Pay");
    expect(screen.getAllByRole("listitem").map((li) => li.textContent)).toEqual(["One", "Two"]);
  });

  it("keeps a heading the dialog's title already says from assistive technology", () => {
    render(<IntroPoints as="p" heading="How Budget works" points={["One"]} size="dialog" />);
    expect(screen.queryByRole("heading")).toBeNull();
    expect(screen.getByText("How Budget works").getAttribute("aria-hidden")).toBe("true");
    expect(screen.queryByTestId("intro-chip")).toBeNull();
  });
});

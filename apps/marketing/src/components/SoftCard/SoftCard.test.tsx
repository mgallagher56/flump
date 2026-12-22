import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { SoftCard } from "./SoftCard";
import { softCard } from "./SoftCard.styles";

const radii = () =>
  screen
    .getByTestId("card")
    .className.split(" ")
    .filter((name) => name.startsWith("bdr_"));

const classes = () => screen.getByTestId("card").className;

describe("SoftCard", () => {
  it("renders the element it is asked for, with its content and data attributes", () => {
    render(
      <ul>
        <SoftCard as="li" data-deal-item="" radius="panel">
          A deeper tool
        </SoftCard>
      </ul>,
    );
    const item = screen.getByRole("listitem");
    expect(item.textContent).toBe("A deeper tool");
    expect(item.getAttribute("data-deal-item")).toBe("");
  });

  it("takes the fill of the band it sits on: the canvas on a card band, the card on a canvas band", () => {
    const { rerender } = render(
      <SoftCard data-testid="card" radius="panel">
        x
      </SoftCard>,
    );
    expect(classes()).toContain(softCard({ band: "card" }));
    rerender(
      <SoftCard band="canvas" data-testid="card" radius="panel">
        x
      </SoftCard>,
    );
    expect(classes()).toContain(softCard({ band: "canvas" }));
    expect(softCard({ band: "canvas" })).not.toBe(softCard({ band: "card" }));
  });

  it("wears the corner it is given in place of the base card's, the caller's class never fighting it", () => {
    const { rerender } = render(
      <SoftCard className="caller" data-testid="card" radius="showcase">
        x
      </SoftCard>,
    );
    expect(radii()).toEqual(["bdr_showcase"]);
    rerender(
      <SoftCard data-testid="card" radius="panel">
        x
      </SoftCard>,
    );
    expect(radii()).toEqual(["bdr_panel"]);
  });

  it("draws the stronger edge only when asked, for a card on a band of its own colour", () => {
    render(
      <SoftCard data-testid="card" edge="strong" radius="panel">
        x
      </SoftCard>,
    );
    expect(classes()).toContain("bd-c_border.strong");
  });
});

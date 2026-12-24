import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { HeroBand } from "./HeroBand";
import { hero } from "./HeroBand.styles";

const band = (props: Partial<Parameters<typeof HeroBand>[0]> = {}) => (
  <HeroBand
    data-testid="hero"
    lead="One plan you can use today."
    orbs={<span data-testid="orbs" />}
    title="Pricing"
    titleId="pricing-title"
    {...props}
  />
);

describe("HeroBand", () => {
  it("is a band labelled by its h1, with the lead, the orbs first and no call to action unless given", () => {
    render(band());
    const region = screen.getByRole("region", { name: "Pricing" });
    expect(region.firstElementChild?.getAttribute("data-testid")).toBe("orbs");
    expect(within(region).getByText("One plan you can use today.")).toBeDefined();
    expect(within(region).queryByRole("link")).toBeNull();
  });

  it("puts the actions under the copy when given", () => {
    render(band({ actions: <a href="/x">Interactive preview</a> }));
    const lead = screen.getByText("One plan you can use today.");
    const link = screen.getByRole("link", { name: "Interactive preview" });
    expect(lead.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("places extra content, such as store badges, after the actions inside the copy column", () => {
    render(
      band({
        actions: <a href="/x">Get started</a>,
        children: <p data-testid="extra">Coming soon to both stores.</p>,
      }),
    );
    const link = screen.getByRole("link", { name: "Get started" });
    const extra = screen.getByTestId("extra");
    expect(link.compareDocumentPosition(extra) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(extra.parentElement).toBe(screen.getByRole("heading", { level: 1 }).parentElement);
  });

  it("draws a picture after the copy when given, and no empty box without one", () => {
    const { unmount } = render(band({ picture: <span data-testid="picture" /> }));
    const inner = screen.getByRole("heading", { level: 1 }).parentElement?.parentElement;
    expect(inner?.lastElementChild?.contains(screen.getByTestId("picture"))).toBe(true);
    expect(inner?.childElementCount).toBe(2);
    unmount();
    render(band());
    expect(
      screen.getByRole("heading", { level: 1 }).parentElement?.parentElement?.childElementCount,
    ).toBe(1);
  });

  it("leaves out a label that only repeats the title, and keeps one that does not", () => {
    const { unmount } = render(band({ label: "Pricing" }));
    expect(screen.queryByText("Pricing", { selector: "p" })).toBeNull();
    unmount();
    render(band({ label: "Plans" }));
    expect(screen.getByText("Plans", { selector: "p" })).toBeDefined();
  });

  it("is the shorter band when compact, the full one otherwise", () => {
    const { unmount } = render(band({ compact: true }));
    expect(screen.getByTestId("hero").className).toBe(hero({ compact: true }));
    unmount();
    render(band());
    expect(screen.getByTestId("hero").className).toBe(hero({ compact: false }));
    expect(hero({ compact: true })).not.toBe(hero({ compact: false }));
  });
});

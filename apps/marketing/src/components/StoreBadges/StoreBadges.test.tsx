import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { StoreBadges } from "./StoreBadges";
import { root } from "./StoreBadges.styles";

vi.mock("../../utils/url", () => ({ getAppUrl: () => "https://app.example.test" }));

describe("StoreBadges", () => {
  it("shows the stores' own badges, Apple's first, as pictures that are not links or buttons", () => {
    render(<StoreBadges />);
    const list = screen.getByRole("list", { name: "App stores" });
    const items = within(list).getAllByRole("listitem");
    const pictures = within(list).getAllByRole("img");
    expect(pictures.map((img) => img.getAttribute("alt"))).toEqual([
      "App Store, coming soon",
      "Google Play, coming soon",
    ]);
    // Both at one height: Google's badge may not be smaller than Apple's (Google Play guidelines).
    expect(pictures.map((img) => img.className)).toEqual([
      pictures[0]?.className,
      pictures[0]?.className,
    ]);
    expect(items.map((item) => item.getAttribute("data-store"))).toEqual([
      "app-store",
      "google-play",
    ]);
    // Nothing to press until the app is in the stores (owner, 9 and 11 Dec 2026).
    expect(within(list).queryAllByRole("link")).toHaveLength(0);
    expect(within(list).queryAllByRole("button")).toHaveLength(0);
  });

  it("offers Join the waitlist, to the web app's sign-in page, which has the waitlist", () => {
    render(<StoreBadges />);
    const links = screen.getAllByRole("link");
    expect(links.map((a) => a.textContent)).toEqual(["Join the waitlist"]);
    expect(links[0]?.getAttribute("href")).toBe("https://app.example.test/login");
    expect(links[0]?.getAttribute("data-variant")).toBe("primary");
  });

  it("says where the app is coming, and leaves the button out when asked", () => {
    render(<StoreBadges waitlist={false} />);
    expect(screen.getByText("Coming soon to both stores.")).toBeDefined();
    expect(screen.queryAllByRole("link")).toHaveLength(0);
  });

  it("claims no store availability in its words, and leaves the trademark credit to the footer", () => {
    const { container } = render(<StoreBadges />);
    expect(container.textContent).not.toMatch(/download|get it on|available on/i);
    // The credit moved to the footer's small print (owner, 20 Dec 2026): Footer.test.tsx.
    expect(container.textContent).not.toMatch(/trademark|service mark/i);
  });

  it("draws the compact row for the hero and phone menu: smaller badges, no button", () => {
    render(<StoreBadges size="compact" />);
    const pictures = within(screen.getByRole("list", { name: "App stores" })).getAllByRole("img");
    const full = render(<StoreBadges />).container.querySelector("img");
    expect(pictures[0]?.className).not.toBe(full?.className);
    expect(pictures).toHaveLength(2);
    expect(screen.queryAllByRole("link")).toHaveLength(1);
    expect(screen.getAllByText("Coming soon to both stores.")).toHaveLength(2);
  });

  it("centres on phones by default and keeps to the start under a hero's left-aligned copy", () => {
    const centred = render(<StoreBadges data-testid="centred" size="compact" />);
    const start = render(<StoreBadges align="start" data-testid="start" size="compact" />);
    expect(screen.getByTestId("centred").className).toBe(
      root({ size: "compact", align: "centre" }),
    );
    expect(screen.getByTestId("start").className).toBe(root({ size: "compact", align: "start" }));
    expect(screen.getByTestId("start").className).not.toBe(screen.getByTestId("centred").className);
    centred.unmount();
    start.unmount();
  });

  it("keeps the coming soon line with the badges it is about, before the waitlist", () => {
    render(<StoreBadges />);
    const group = screen.getByRole("list", { name: "App stores" }).parentElement;
    const line = screen.getByText(/^Coming soon/);
    const link = screen.getByRole("link", { name: "Join the waitlist" });
    expect(group?.contains(line)).toBe(true);
    expect(group?.contains(link)).toBe(false);
    expect(line.compareDocumentPosition(link)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });
});

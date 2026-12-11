import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { StoreBadges } from "./StoreBadges";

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

  it("claims no store availability in its words, and credits both stores' trademarks", () => {
    const { container } = render(<StoreBadges />);
    expect(container.textContent).not.toMatch(/download|get it on|available on/i);
    expect(container.textContent).toContain("App Store is a service mark of Apple Inc.");
    expect(container.textContent).toContain(
      "Google Play and the Google Play logo are trademarks of Google LLC.",
    );
  });
});

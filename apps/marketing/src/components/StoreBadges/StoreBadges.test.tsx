import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { StoreBadges } from "./StoreBadges";

vi.mock("../../utils/url", () => ({ getAppUrl: () => "https://app.example.test" }));

describe("StoreBadges", () => {
  it("shows both stores as greyed 'Coming soon' badges that are not links or buttons", () => {
    render(<StoreBadges />);
    const list = screen.getByRole("list", { name: "App stores" });
    const items = within(list).getAllByRole("listitem");
    expect(items.map((item) => item.textContent)).toEqual([
      "Coming soon toApp Store",
      "Coming soon toGoogle Play",
    ]);
    expect(items.map((item) => item.getAttribute("data-store"))).toEqual([
      "app-store",
      "google-play",
    ]);
    // Nothing to press until the app is in the stores (owner, 9 Dec 2026).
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

  it("claims no store availability and no download", () => {
    const { container } = render(<StoreBadges />);
    expect(container.textContent).not.toMatch(/download|get it on|available on/i);
  });
});

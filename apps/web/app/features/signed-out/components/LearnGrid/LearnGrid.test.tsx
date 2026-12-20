import { LEARN_GUIDES } from "@repo/ui/learn";
import { render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vite-plus/test";
import { LearnGrid } from "./LearnGrid";

vi.mock("react-router", () => ({
  Link: ({ children, to, className }: { children: ReactNode; to: string; className?: string }) => (
    <a className={className} href={to}>
      {children}
    </a>
  ),
}));

describe("LearnGrid", () => {
  it("lists every guide in display order, each linking to its page", () => {
    render(<LearnGrid />);
    const list = screen.getByRole("list", { name: "Money guides" });
    const links = within(list).getAllByRole("link");
    expect(links.map((a) => a.getAttribute("href"))).toEqual(
      LEARN_GUIDES.map((g) => `/learn/${g.slug}`),
    );
    expect(
      within(list)
        .getAllByRole("heading", { level: 2 })
        .map((h) => h.textContent),
    ).toEqual(LEARN_GUIDES.map((g) => g.title));
  });

  it("colours each tile by the guide's area, with the icon hidden from screen readers", () => {
    const { container } = render(
      <LearnGrid guides={LEARN_GUIDES.filter((g) => g.slug === "understanding-mortgages")} />,
    );
    const tile = container.querySelector('[data-domain="mortgage"]');
    expect(tile?.getAttribute("aria-hidden")).toBe("true");
    expect(screen.getByText(/Read the guide/)).toBeTruthy();
  });
});

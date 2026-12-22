import { companyLine } from "@flump/business-details";
import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vite-plus/test";
import { SUPPORT_EMAIL } from "~/utils/support";
import { SignedOutFooter } from "./SignedOutFooter";

const beta = vi.hoisted(() => ({ inviteOnly: false }));
vi.mock("~/hooks/useInviteOnly", () => ({ useInviteOnly: () => beta.inviteOnly }));

vi.mock("react-router", () => ({
  useRouteLoaderData: () => ({ marketingUrl: "https://flump.example" }),
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}));

describe("SignedOutFooter", () => {
  it("renders the calculator, money guide, account and support links", () => {
    render(<SignedOutFooter />);
    expect(screen.getByRole("navigation", { name: "Calculators and guides" })).toBeDefined();
    expect(screen.getByRole("link", { name: "All calculators" }).getAttribute("href")).toBe(
      "/tools",
    );
    expect(screen.getByRole("link", { name: "Money guides" }).getAttribute("href")).toBe("/learn");
    expect(
      screen.getByRole("link", { name: "Where to get help with money" }).getAttribute("href"),
    ).toBe("/learn/help");
    expect(screen.getByRole("link", { name: "Sign up" }).getAttribute("href")).toBe("/signup");
    expect(screen.getByRole("link", { name: "Sign in" }).getAttribute("href")).toBe("/login");
    expect(screen.getByRole("link", { name: "Send feedback" }).getAttribute("href")).toContain(
      SUPPORT_EMAIL,
    );
  });

  it("offers sign in and no sign up while the beta is invite-only", () => {
    beta.inviteOnly = true;
    try {
      render(<SignedOutFooter />);
      expect(screen.queryByRole("link", { name: "Sign up" })).toBeNull();
      expect(screen.getByRole("link", { name: "Sign in" }).getAttribute("href")).toBe("/login");
    } finally {
      beta.inviteOnly = false;
    }
  });

  it("lists no per-tool links, only All calculators (same rule as marketing)", async () => {
    const { TOOL_CATALOGUE } = await import("@repo/ui/tools");
    render(<SignedOutFooter />);
    for (const tool of TOOL_CATALOGUE) {
      expect(screen.queryByRole("link", { name: tool.shortTitle })).toBeNull();
    }
  });

  it("links the four legal pages on the marketing site under Legal", () => {
    render(<SignedOutFooter />);
    const legal = screen.getByRole("navigation", { name: "Legal" });
    expect(
      Array.from(legal.querySelectorAll("a")).map((a) => [a.textContent, a.getAttribute("href")]),
    ).toEqual([
      ["Privacy", "https://flump.example/privacy"],
      ["Terms", "https://flump.example/terms"],
      ["Cookies and storage", "https://flump.example/cookies"],
      ["Accessibility", "https://flump.example/accessibility"],
    ]);
  });

  it("shows the company line from the business details config", () => {
    const { container } = render(<SignedOutFooter />);
    expect(container.textContent).toContain(companyLine(new Date().getFullYear()));
  });
});

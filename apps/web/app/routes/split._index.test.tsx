import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { SHARED_LISBON } from "~/features/split-costs/splitCosts.fixtures";

const page = vi.hoisted(() => ({ shared: null as unknown, root: {} as object }));
vi.mock("react-router", () => ({
  useLoaderData: () => ({ shared: page.shared }),
  useRouteLoaderData: () => page.root,
  isRouteErrorResponse: () => false,
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}));
vi.mock("~/features/split-costs/split-link.server", () => ({ loadSharedGroup: vi.fn() }));
vi.mock("~/features/feedback/components/RouteErrorBoundary/RouteErrorBoundary", () => ({
  RouteErrorBoundary: () => null,
}));

import SharedGroupRoute from "./split._index";

const SHARED = {
  group: SHARED_LISBON,
  me: null,
  offer: { kind: "account", groups: true },
  marketingUrl: "https://site.example",
};
const CREDIT = /trademarks of Apple Inc/;

describe("/split", () => {
  beforeEach(() => {
    page.shared = SHARED;
    page.root = { user: null, marketingUrl: "https://site.example" };
  });

  it("keeps the site's menu: it does not ask for the focused shell", async () => {
    expect(Object.keys(await import("./split._index"))).not.toContain("handle");
  });

  it("has the public pages' footer signed out, with the stores' credit for their badges", () => {
    render(<SharedGroupRoute />);
    expect(screen.getByRole("link", { name: "All calculators" }).getAttribute("href")).toBe(
      "/tools",
    );
    expect(screen.getByText(CREDIT)).toBeDefined();
  });

  it("leaves the credit out for a link that does not work, which shows no badges", () => {
    page.shared = null;
    render(<SharedGroupRoute />);
    expect(screen.getByRole("link", { name: "All calculators" })).toBeDefined();
    expect(screen.queryByText(CREDIT)).toBeNull();
  });

  it("leaves the signed-out footer out for somebody signed in", () => {
    page.root = { user: { id: "u1" } };
    page.shared = { ...SHARED, offer: null };
    render(<SharedGroupRoute />);
    expect(screen.getByRole("heading", { level: 1, name: "Lisbon" })).toBeDefined();
    expect(screen.queryByRole("link", { name: "All calculators" })).toBeNull();
  });
});

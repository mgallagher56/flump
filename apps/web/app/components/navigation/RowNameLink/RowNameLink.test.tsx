import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vite-plus/test";
import { RowNameLink } from "./RowNameLink";

// The global setup renders router links as their children only; here the destination matters.
vi.mock("react-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-router")>()),
  Link: ({ children, to, ...rest }: { children?: ReactNode; to: string }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}));

describe("RowNameLink", () => {
  it("is a link to the item's page, named by the item alone", () => {
    render(<RowNameLink to="/app/accounts/pen-1">Workplace pension</RowNameLink>);
    const link = screen.getByRole("link", { name: "Workplace pension" });
    expect(link.getAttribute("href")).toBe("/app/accounts/pen-1");
  });

  it("ends in a chevron that screen readers skip, the resting cue that the row opens", () => {
    render(<RowNameLink to="/app/accounts/isa-1">Stocks ISA</RowNameLink>);
    const link = screen.getByRole("link", { name: "Stocks ISA" });
    const chevron = link.lastElementChild;
    expect(chevron?.getAttribute("aria-hidden")).toBe("true");
    expect(chevron?.querySelector("svg")).not.toBeNull();
  });
});

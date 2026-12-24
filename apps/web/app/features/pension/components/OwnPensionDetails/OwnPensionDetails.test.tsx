import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vite-plus/test";
import { OwnPensionDetails } from "./OwnPensionDetails";

vi.mock("react-router", () => ({
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}));

const rows = () => Array.from(document.querySelectorAll("dl > div")).map((row) => row.textContent);

describe("<OwnPensionDetails />", () => {
  it("shows the pots and the income, with nothing about an employer to fill in", () => {
    render(
      <OwnPensionDetails income={60_000} savedPercent={0}>
        <p>The pots</p>
      </OwnPensionDetails>,
    );
    expect(screen.getByRole("heading", { level: 2, name: "Your pots" })).toBeDefined();
    expect(screen.getByRole("heading", { level: 3, name: "Your income" })).toBeDefined();
    expect(screen.getByText("The pots")).toBeDefined();
    expect(rows()).toEqual(["Income before tax£60,000 a year"]);
    expect(screen.queryByText(/employer|salary sacrifice/i)).toBeNull();
    expect(screen.queryByText(/left out here/)).toBeNull();
  });

  it("points to Profile for the income and to Self Assessment for what was paid", () => {
    render(<OwnPensionDetails income={60_000} savedPercent={0} />);
    expect(screen.getByRole("link", { name: "Edit in Profile" }).getAttribute("href")).toBe(
      "/app/profile#settings-age-and-pay",
    );
    expect(screen.getByRole("link", { name: "Open Self Assessment" }).getAttribute("href")).toBe(
      "/app/self-assessment",
    );
  });

  it("no income reads Not set, never £0, and a saved rate is said to be left out", () => {
    render(<OwnPensionDetails income={null} savedPercent={5} />);
    expect(rows()).toEqual(["Income before taxNot set"]);
    expect(screen.getByText(/The 5% contribution in your profile is left out here/)).toBeDefined();
  });
});

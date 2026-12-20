import { DELTA_PANEL_COPY } from "@repo/ui";
import { expectPageRules } from "@repo/ui/testing";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { payRiseResult, taxYearInWords } from "./payRise";
import { DEFAULT_SALARY_GBP, PayRiseTeaser } from "./PayRiseTeaser";

const renderTeaser = () =>
  render(
    <MemoryRouter>
      <PayRiseTeaser />
    </MemoryRouter>,
  );

describe("payRiseResult", () => {
  it("keeps 72% of a rise inside the basic rate band (20% tax, 8% NI)", () => {
    const r = payRiseResult(39_000, 2000);
    expect(r.keptAnnual).toBeCloseTo(1440, 0);
    expect(r.extraIncomeTax).toBeCloseTo(400, 0);
    expect(r.extraNationalInsurance).toBeCloseTo(160, 0);
    expect(r.keptPct).toBeCloseTo(72, 0);
    expect(r.entersTaperBand).toBe(false);
  });

  it("flags the taper band only when the visitor's own figures reach it", () => {
    expect(payRiseResult(99_000, 2000).entersTaperBand).toBe(true);
    expect(payRiseResult(130_000, 2000).entersTaperBand).toBe(false);
    expect(payRiseResult(60_000, 5000).entersTaperBand).toBe(false);
  });
});

const { persistOnboardingSeed, cta } = vi.hoisted(() => ({
  persistOnboardingSeed: vi.fn(),
  // Invite-only: there is no sign-up call to action (owner, 28 Nov 2026).
  cta: { current: null as null | { href: string; label: string; external: boolean } },
}));

vi.mock("@flump/finance-engine", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@flump/finance-engine")>()),
  persistOnboardingSeed,
}));

vi.mock("../../utils/site", () => ({ signupCta: () => cta.current }));

describe("PayRiseTeaser", () => {
  afterEach(() => {
    persistOnboardingSeed.mockClear();
    cta.current = null;
  });

  it("starts from a typical salary, not the £100k band, and shows no taper note", () => {
    renderTeaser();
    expect(DEFAULT_SALARY_GBP).toBe(39_000);
    const outcome = screen.getByTestId("pay-rise-outcome");
    expect(within(outcome).getByText("£1,440 a year")).toBeDefined();
    // 1,440 a year / 12 = 120 a month.
    expect(screen.getByTestId("pay-rise-monthly").textContent).toBe("£120 a month");
    expect(screen.queryByTestId("pay-rise-taper-note")).toBeNull();
  });

  it("updates the estimate when the rise changes and explains the taper if reached", () => {
    renderTeaser();
    fireEvent.change(screen.getByLabelText("Pay rise (a year)"), {
      target: { value: "1000" },
    });
    expect(screen.getByText("£720 a year")).toBeDefined();
    // 39,000 to 40,000: 1,000 x (1 - 20% - 8%) = 720 a year, / 12 = 60 a month.
    expect(screen.getByTestId("pay-rise-monthly").textContent).toBe("£60 a month");

    fireEvent.change(screen.getByLabelText("Salary before tax"), {
      target: { value: "99500" },
    });
    expect(screen.getByTestId("pay-rise-taper-note").textContent).toMatch(
      /Personal Allowance reduces by £1 for every £2/,
    );
  });

  it("carries the one notice, led by the unverified estimate label with its wording in a tip (ruling 3, R6)", () => {
    const { container } = renderTeaser();
    const notice = screen.getByRole("note");
    expect(notice.textContent?.startsWith(DELTA_PANEL_COPY.unverifiedBadge)).toBe(true);
    // The fixed sentences sit one tap away, word for word.
    const detail =
      "These tax figures have not yet been checked and signed off. Check them with HMRC before you rely on them.";
    expect(screen.queryByText(detail)).toBeNull();
    fireEvent.click(within(notice).getByRole("button", { name: "About Unverified estimate" }));
    expect(screen.getByText(detail)).toBeDefined();
    expect(`Unverified estimate. ${detail}`).toBe(DELTA_PANEL_COPY.unverifiedBanner);
    // The assumptions are always visible, with the tax year in words.
    expect(screen.getByTestId("pay-rise-assumptions").textContent).toMatch(
      /^Uses \d{4} to \d{4} rates outside Scotland, with no pension or student loan\.$/,
    );
    expect(screen.queryByRole("button", { name: "More" })).toBeNull();
    expect(taxYearInWords("2026/27")).toBe("2026 to 2027");
    expectPageRules(container, { projectionNotices: 1 });
  });

  it("invite-only: links to the Income page, no invite button and nothing stored", () => {
    renderTeaser();
    const link = screen.getByRole("link", { name: "About income in Flump" });
    expect(link.getAttribute("href")).toBe("/features/pay");
    expect(document.querySelector('a[href^="/tools"]')).toBeNull();
    expect(screen.queryByText(/request an invite/i)).toBeNull();
    expect(persistOnboardingSeed).not.toHaveBeenCalled();
  });

  it("open sign-up: stores only the visitor's own salary as the seed", () => {
    cta.current = { href: "https://app.example/signup", label: "Get started", external: true };
    renderTeaser();
    fireEvent.click(screen.getByRole("button", { name: "Start with this salary" }));
    expect(persistOnboardingSeed).toHaveBeenCalledWith(
      expect.objectContaining({ annualGrossSalary: DEFAULT_SALARY_GBP }),
    );
  });

  it("on the Pay page: an h3 inside the page's own section, and no link", () => {
    render(
      <MemoryRouter>
        <PayRiseTeaser embedded link="none" />
      </MemoryRouter>,
    );
    expect(
      screen.getByRole("heading", { level: 3, name: "What you keep from a pay rise" }),
    ).toBeDefined();
    expect(screen.queryByRole("heading", { level: 2 })).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
  });
});

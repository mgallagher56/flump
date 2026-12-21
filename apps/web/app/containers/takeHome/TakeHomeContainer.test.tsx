import { expectPageRules, findFigures } from "@repo/ui/testing";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const profileState: { profile: object } = { profile: {} };
/** The shared profile store; null means it holds the same row as the loader. */
const storeState: { profile: object | null } = { profile: null };

const SAVED_PROFILE = {
  annualSalary: 45_000,
  employmentType: "employed",
  taxRegion: "ENGLAND",
  pensionPercent: 5,
  isSalarySacrifice: false,
  studentLoanPlans: ["PLAN_2"],
};

vi.mock("react-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-router")>()),
  useLoaderData: () => ({ userProfile: profileState.profile }),
}));
vi.mock("~/hooks/useUserProfile", async (importOriginal) => ({
  ...(await importOriginal<typeof import("~/hooks/useUserProfile")>()),
  useUserProfile: () => ({
    profile: storeState.profile ?? profileState.profile,
  }),
}));

import { DEFAULT_PROFILE } from "~/hooks/useUserProfile";
import TakeHomeContainer from "./TakeHomeContainer";

const PAY_PARTS = ["Income Tax", "National Insurance", "Pension", "Student loan"];

/** The scenario zone starts closed below the saved figures. */
const openZone = () =>
  fireEvent.click(screen.getByRole("button", { name: "Show estimate: change your pay" }));

describe("<TakeHomeContainer /> with saved figures", () => {
  beforeEach(() => {
    profileState.profile = { ...SAVED_PROFILE };
    storeState.profile = null;
  });

  it("draws the full page on its first render, before the profile store is filled (P61)", () => {
    // The root profile is still DEFAULT_PROFILE; the page reads its own loader row, so the first
    // render already shows what the saved row gives and nothing changes size later: the strip of
    // three, with the pension and student loan card (5% pension and Plan 2).
    storeState.profile = DEFAULT_PROFILE;
    const { container } = render(<TakeHomeContainer />);
    expect(container.querySelectorAll("[data-kpi-value]")).toHaveLength(3);
    expect(screen.getByText("Pension and student loan")).toBeDefined();
    expect(screen.queryByRole("link", { name: "Add your details" })).toBeNull();
  });

  // Slice 8: no browser baseline is read any more, so this proves the saved salary is used.
  it("uses the saved salary", () => {
    const { container } = render(<TakeHomeContainer />);
    // £45,000 saved is £3,750 a month before tax.
    expect(container.textContent).toContain("£3,750");
  });

  it("follows the loader when it brings a new saved salary, as after saving pay elsewhere", () => {
    const { container, rerender } = render(<TakeHomeContainer />);
    // £45,000 a year is £3,750 a month before tax.
    expect(container.textContent).toContain("£3,750");
    profileState.profile = { ...SAVED_PROFILE, annualSalary: 60_000 };
    rerender(<TakeHomeContainer />);
    // £60,000 a year is £5,000 a month before tax.
    expect(container.textContent).toContain("£5,000");
    expect(container.textContent).not.toContain("£3,750");
  });

  it("meets the page rules: figure budget, one hero, one notice, at most one primary button", () => {
    const { container } = render(<TakeHomeContainer />);
    // The page's one notice sits after the scenario zone, so it shows while the zone is closed:
    // the hero's "Estimated" tag needs the full unverified sentence on the page (R6, 20 Dec).
    expectPageRules(container, { maxFigures: 9, maxNotSet: 0, projectionNotices: 1 });
    openZone();
    expectPageRules(container, { maxFigures: 9, maxNotSet: 0, projectionNotices: 1 });
    // A strip of three, never one (RESCORE take-home).
    expect(container.querySelectorAll("[data-kpi-value]")).toHaveLength(3);
    expect(container.querySelectorAll('[data-tone="hero"]')).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 1, name: "Income" })).toBeDefined();
  });

  it("shows no pence on any figure", () => {
    const { container } = render(<TakeHomeContainer />);
    const money = findFigures(container).filter((f) => f.kind === "money");
    expect(money.length).toBeGreaterThan(0);
    for (const f of money) {
      expect(f.text).not.toMatch(/\.\d{2}\b/);
    }
    expect(container.textContent).not.toMatch(/£[\d,]+\.\d{2}\b/);
  });

  it("names each pay part once, in the table behind Show details, and the estimate once up front", () => {
    const { container } = render(<TakeHomeContainer />);
    const text = container.textContent ?? "";
    expect(text).not.toMatch(/You take home/);
    // The table repeats the strip, so it waits behind the disclosure.
    expect(screen.queryByRole("table", { name: "Where your pay goes each month" })).toBeNull();
    let card: HTMLElement | null = screen.getByText("Monthly take-home pay");
    while (card && !/£/.test(card.textContent ?? "")) {
      card = card.parentElement;
    }
    const amount = /£[\d,]+/.exec(card?.textContent ?? "")?.[0];
    expect(amount).toBeDefined();
    expect(findFigures(container).filter((f) => f.text === amount)).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Show details" }));
    const table = screen.getByRole("table", { name: "Where your pay goes each month" });
    const counts = PAY_PARTS.map((label) => [
      label,
      within(table).getAllByText(new RegExp(`^${label}$`)).length,
    ]);
    expect(counts).toEqual(PAY_PARTS.map((label) => [label, 1]));
  });

  it("the hero is the take-home estimate, tagged Estimated inside the hero", () => {
    const { container } = render(<TakeHomeContainer />);
    const hero = container.querySelector('[data-tone="hero"]');
    expect(hero?.textContent).toContain("Monthly take-home pay");
    expect(hero?.textContent).not.toContain("Salary before tax");
    expect(hero?.textContent).not.toContain("£45,000");
    // Owner, 20 December 2026: the tag reads "Estimated"; the full sentence stays in the notice.
    expect(hero?.querySelector("[data-estimate-label]")?.textContent).toBe("Estimated");
    expect(screen.getByText("Monthly pay before tax")).toBeDefined();
    // The strip's pay before tax card has no "Your saved salary, a month" caption (T3).
    expect(container.textContent).not.toContain("Your saved salary, a month");
  });

  it("keeps the saved breakdown outside the scenario zone, which holds the one what-if", () => {
    render(<TakeHomeContainer />);
    openZone();
    const zone = screen.getByTestId("scenario-zone");
    const breakdown = screen.getByTestId("take-home-breakdown");
    expect(zone.contains(breakdown)).toBe(false);
    expect(zone.contains(screen.getByTestId("hero-figure"))).toBe(false);
    expect(within(zone).queryAllByRole("tab")).toEqual([]);
    expect(
      within(zone).getByLabelText("Increase or decrease in pay a year, before tax"),
    ).toBeDefined();
    expect(zone.textContent).toContain(
      "See how your take-home pay would change with an increase or decrease.",
    );
    // The one notice sits after the zone, outside it, and carries the "Unverified estimate"
    // sentence.
    expect(within(zone).queryByRole("note")).toBeNull();
    const notice = screen.getByRole("note");
    expect(zone.contains(notice)).toBe(false);
    expect(notice.textContent).toMatch(/^Unverified estimate\./);
  });

  it("has no weekly or daily strip, no £100,000 line and no bottom disclaimer", () => {
    const { container } = render(<TakeHomeContainer />);
    const text = container.textContent ?? "";
    expect(text).not.toMatch(/Weekly|Daily|Where you stand|100,000|for guidance only/);
    expect(text).not.toMatch(/gross|Qualifying/i);
  });

  it("keeps Show details to the table: no share, pay after pension or estimate lines (T5)", () => {
    const { container } = render(<TakeHomeContainer />);
    fireEvent.click(screen.getByRole("button", { name: "Show details" }));
    expect(screen.getByRole("table", { name: "Where your pay goes each month" })).toBeDefined();
    const text = container.textContent ?? "";
    expect(text).not.toContain("Share of pay not taken home");
    expect(text).not.toContain("Pay after pension, before tax");
    expect(text).not.toMatch(/Estimate for \d{4}\/\d{2}/);
    expect(text).not.toMatch(/^Assuming|Assuming /);
  });

  it("offers no savings forecast hand-over and no calculator link in the zone (T9)", () => {
    render(<TakeHomeContainer />);
    openZone();
    const zone = screen.getByTestId("scenario-zone");
    expect(within(zone).queryByRole("button", { name: /savings forecast/ })).toBeNull();
    expect(within(zone).queryByRole("link")).toBeNull();
    expect(zone.textContent).not.toMatch(/pay rise calculator|savings forecast/);
  });
});

describe("<TakeHomeContainer /> without a saved salary", () => {
  beforeEach(() => {
    profileState.profile = { ...SAVED_PROFILE, annualSalary: null };
  });

  // Slice 8: there is no browser baseline to fall back to; with no saved salary the page asks for it.
  it("never falls back to a browser salary when none is saved", () => {
    const { container } = render(<TakeHomeContainer />);
    expect(screen.getByText(/Add your salary before tax/)).toBeDefined();
    expect(container.textContent).not.toContain("£2,500");
  });

  it("shows one setup prompt with one button, and no £0 figures, tabs or zone", () => {
    const { container } = render(<TakeHomeContainer />);
    expectPageRules(container, { maxFigures: 0, projectionNotices: 0 });
    expect(screen.getByText(/Add your salary before tax/)).toBeDefined();
    expect(screen.getByRole("link", { name: "Add salary" }).getAttribute("href")).toBe(
      "/app/profile#settings-age-and-pay",
    );
    expect(screen.queryByTestId("scenario-zone")).toBeNull();
    expect(screen.queryByRole("tab")).toBeNull();
    expect(container.textContent).not.toContain("£0");
  });

  it("shows the setup prompt, never £0, when a saved profile has no salary", () => {
    // A profile row exists (it has an id) but no salary is saved: an unknown salary is not shown
    // as £0 (slice 8: no browser baseline is read).
    profileState.profile = { ...SAVED_PROFILE, id: "profile-1", annualSalary: null };
    const { container } = render(<TakeHomeContainer />);
    expect(screen.getByText(/Add your salary before tax/)).toBeDefined();
    expect(container.textContent).not.toContain("£2,500");
    expect(container.textContent).not.toContain("£0");
  });
});

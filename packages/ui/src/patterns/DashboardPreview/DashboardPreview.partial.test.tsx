import type { SAMPLE_HOUSEHOLDS } from "@flump/finance-engine";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { KpiStrip } from "../KpiStrip/KpiStrip";
import { DashboardPreview } from "./DashboardPreview";

/**
 * The preview's rule that "a card whose figure it does not know is left out". The shipped samples
 * know every figure, so these tests give the renter sample fewer rows.
 */
type Fixture = (typeof SAMPLE_HOUSEHOLDS)["renter"]["fixture"];
const sample = vi.hoisted(() => ({ change: null as ((fixture: Fixture) => Fixture) | null }));

vi.mock("@flump/finance-engine", async (importOriginal) => {
  const engine = await importOriginal<{ SAMPLE_HOUSEHOLDS: typeof SAMPLE_HOUSEHOLDS }>();
  const { renter } = engine.SAMPLE_HOUSEHOLDS;
  return {
    ...engine,
    SAMPLE_HOUSEHOLDS: {
      ...engine.SAMPLE_HOUSEHOLDS,
      renter: {
        ...renter,
        get fixture() {
          return sample.change ? sample.change(renter.fixture) : renter.fixture;
        },
      },
    },
  };
});

const show = (change: (fixture: Fixture) => Partial<Fixture>, className?: string) => {
  sample.change = (fixture) => ({ ...fixture, ...change(fixture) });
  render(<DashboardPreview className={className} id="dash" />);
};
const without = (fixture: Fixture, ...types: Array<string>) =>
  fixture.accounts.filter((account) => !types.includes(String(account.type)));

const sections = () =>
  Array.from(screen.getByTestId("dash-sections").querySelectorAll("[data-section-card]")).map(
    (card) => card.getAttribute("data-section-card"),
  );
const kpiLabels = () =>
  ["Left over each month", "What you owe", "Pension pots"].filter((label) =>
    screen.queryByText(label),
  );
const stripLook = () => screen.getByTestId("dash-kpis").firstElementChild?.className;

afterEach(() => {
  sample.change = null;
});

const strip = (columns: 1 | 2 | 3) => {
  const { container, unmount } = render(<KpiStrip columns={columns}>{null}</KpiStrip>);
  const look = container.firstElementChild?.className;
  unmount();
  return look;
};

describe("DashboardPreview: a household with figures missing", () => {
  it("shows only net worth and the account count when nothing else is known", () => {
    // One current account of 500, no budget, no salary and no rent saved.
    show((fixture) => ({
      accounts: [{ id: "only", name: "Current account", type: "Current", balance: 500 }],
      budget: [],
      profile: {
        ...fixture.profile,
        annualSalary: null,
        monthlyHousingCost: undefined,
      },
    }));
    expect(screen.getByText("£500")).toBeDefined();
    expect(sections()).toEqual(["accounts"]);
    expect(within(screen.getByTestId("dash-section-accounts")).getByText("1")).toBeDefined();
    // No strip at all, rather than an empty one.
    expect(screen.queryByTestId("dash-kpis")).toBeNull();
  });

  it("does not call a cost that is not rent rent", () => {
    // Living with family and paying 850 a month towards the home.
    show((fixture) => ({ profile: { ...fixture.profile, housingStatus: "living_with_family" } }));
    expect(sections()).toEqual(["budget", "accounts"]);
  });

  it("leaves out what is owed and the pension when there is none", () => {
    show((fixture) => ({ accounts: without(fixture, "Credit Card", "Pension") }));
    expect(kpiLabels()).toEqual(["Left over each month"]);
  });

  it("sizes the strip to the number of figures in it", () => {
    const wanted = [strip(1), strip(2), strip(3)];
    expect(new Set(wanted).size).toBe(3);
    const looks = [["Credit Card", "Pension"], ["Pension"], []].map((missing) => {
      show((fixture) => ({ accounts: without(fixture, ...missing) }));
      const look = stripLook();
      cleanup();
      return look;
    });
    expect(looks).toEqual(wanted);
  });

  it("adds a student loan to what is owed", () => {
    // 1,000 on the card and 2,000 of student loan.
    show((fixture) => ({
      accounts: [
        ...fixture.accounts,
        { id: "loan", name: "Student loan", type: "Student Loan", balance: 2000 },
      ],
    }));
    expect(within(screen.getByTestId("dash-kpis")).getByText("£3,000")).toBeDefined();
  });

  it("shows every amount in whole pounds", () => {
    // 1,500.40 + 8,500 + 31,000.20 - 1,000.30 = 40,000.30. Rent 850.30 makes spending
    // 850.30 + 260 + 280 + 40 + 300 = 1,730.30, and 2,277 - 1,730.30 - 200 leaves 346.70.
    const pence: Record<string, number> = {
      Current: 1500.4,
      Pension: 31_000.2,
      "Credit Card": 1000.3,
    };
    show((fixture) => ({
      accounts: fixture.accounts.map((account) => ({
        ...account,
        balance: pence[String(account.type)] ?? account.balance,
      })),
      budget: fixture.budget.map((row) => (row.name === "Rent" ? { ...row, amount: 850.3 } : row)),
    }));
    for (const amount of ["£40,000", "£1,000", "£31,000", "£1,730", "£347"]) {
      expect(screen.getAllByText(amount)).toHaveLength(1);
    }
  });

  it("puts a given class beside its own, and adds nothing when there is none", () => {
    show(() => ({}), "wide");
    const withClass = screen.getByTestId("dash").className;
    cleanup();
    show(() => ({}));
    const own = screen.getByTestId("dash").className;
    expect(own).toBe(own.trim());
    expect(withClass).toBe(`${own} wide`);
  });
});

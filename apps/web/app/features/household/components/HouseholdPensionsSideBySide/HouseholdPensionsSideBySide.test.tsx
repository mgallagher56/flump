import type { HouseholdViewAccount } from "@flump/api-contract";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { HouseholdPensionsSideBySide } from "./HouseholdPensionsSideBySide";

const pension = (
  overrides: Partial<HouseholdViewAccount> & {
    name: string;
    wholeBalance: number;
    addedBy: "you" | "other";
  },
): HouseholdViewAccount => ({
  accountId: null,
  type: "Pension",
  accountSubtype: null,
  childMoney: false,
  ownership: "sole",
  myShare: null,
  history: [],
  original: null,
  ...overrides,
});

describe("<HouseholdPensionsSideBySide />", () => {
  it("renders nothing when there are no shared pensions", () => {
    const { container } = render(<HouseholdPensionsSideBySide otherName="Sam" pensions={[]} />);
    expect(container.firstChild).toBeNull();
  });

  it("shows each person's pensions side by side with separate totals and never a merged total", () => {
    // Hand-worked:
    // Your pensions: £40,000 + £10,000 = £50,000
    // Sam's pensions: £35,000
    // Merged total would be £85,000, which must NOT appear.
    render(
      <HouseholdPensionsSideBySide
        otherName="Sam"
        pensions={[
          pension({
            name: "Workplace pension",
            wholeBalance: 40_000,
            addedBy: "you",
            original: null,
          }),
          pension({ name: "Old pension", wholeBalance: 10_000, addedBy: "you", original: null }),
          pension({ name: "Sam SIPP", wholeBalance: 35_000, addedBy: "other", original: null }),
        ]}
      />,
    );
    expect(screen.getByText("Your pensions")).toBeDefined();
    expect(screen.getByText("Sam's pensions")).toBeDefined();
    expect(screen.getByText("£50,000")).toBeDefined();
    expect(screen.getAllByText("£35,000").length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText("£85,000")).toBeNull();
  });

  it("shows a converted pension with its original amount, and adds up the converted ones", () => {
    render(
      <HouseholdPensionsSideBySide
        otherName="Sam"
        pensions={[
          pension({
            name: "Dublin pension",
            wholeBalance: 8000,
            addedBy: "other",
            original: { amount: 10_000, currency: "EUR" },
          }),
          pension({ name: "Sam SIPP", wholeBalance: 35_000, addedBy: "other" }),
        ]}
      />,
    );
    expect(screen.getByText("£8,000")).toBeDefined();
    expect(screen.getByText(/€10,000/)).toBeDefined();
    expect(screen.getByText("£43,000")).toBeDefined();
  });

  it("omits the other person's column when they have no shared pensions, without hinting (G3)", () => {
    render(
      <HouseholdPensionsSideBySide
        otherName="Sam"
        pensions={[
          pension({
            name: "Workplace pension",
            wholeBalance: 40_000,
            addedBy: "you",
            original: null,
          }),
        ]}
      />,
    );
    expect(screen.getByText("Your pensions")).toBeDefined();
    expect(screen.queryByText(/Sam/)).toBeNull();
  });
});

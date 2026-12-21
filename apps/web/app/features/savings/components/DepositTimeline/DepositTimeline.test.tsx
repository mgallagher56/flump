import { DEPOSIT } from "@flump/copy/savings";
import { defaultDepositTarget } from "@flump/finance-engine";
import { sliderStops } from "@repo/ui";
import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vite-plus/test";
import {
  DepositTimeline,
  depositOutcomeText,
  depositRanges,
  reachedByMonth,
  SAVINGS_MONTHLY_BANDS,
  SAVINGS_MONTHLY_MAX,
  SAVINGS_TARGET_BANDS,
  SAVINGS_TARGET_MAX,
} from "./DepositTimeline";
import type { DepositTimelineValues } from "./DepositTimeline";

const values = (over: Partial<DepositTimelineValues> = {}): DepositTimelineValues => ({
  targetDeposit: null,
  monthlySaving: 400,
  startingAmount: 5000,
  ...over,
});

describe("depositOutcomeText", () => {
  it("asks for a target when it is cleared", () => {
    expect(depositOutcomeText(values())).toBe(DEPOSIT.empty);
  });

  it("gives months, and years and months over 24 months", () => {
    expect(depositOutcomeText(values({ targetDeposit: 20_000 }))).toBe(
      "Estimated time to reach target: 3 years 2 months",
    );
    expect(depositOutcomeText(values({ targetDeposit: 9800, monthlySaving: 400 }))).toBe(
      "Estimated time to reach target: 12 months",
    );
    expect(depositOutcomeText(values({ targetDeposit: 5400, monthlySaving: 400 }))).toBe(
      "Estimated time to reach target: 1 month",
    );
  });

  it("says when the starting amount already meets the target", () => {
    expect(depositOutcomeText(values({ targetDeposit: 5000 }))).toBe(
      "Your starting amount already meets this target.",
    );
  });

  it("counts interest at the accounts' rate: 4% turns 3 years 2 months into 2 years 11 months", () => {
    // £5,000 and £400 a month to £20,000. No interest: 15,000 / 400 = 37.5, so 38 months.
    // At 4% AER, r = 1.04^(1/12) - 1 = 0.0032737 and 400 / r = 122,184.42; after n months the
    // balance is (5,000 + 122,184.42) x (1 + r)^n - 122,184.42: n = 34 gives £19,948.62 (short),
    // n = 35 gives £20,413.93. So 35 months, 2 years 11 months.
    expect(depositOutcomeText(values({ targetDeposit: 20_000 }), 4)).toBe(
      "Estimated time to reach target: 2 years 11 months",
    );
    // No rate saved on any account (null): the no-interest answer.
    expect(depositOutcomeText(values({ targetDeposit: 20_000 }), null)).toBe(
      "Estimated time to reach target: 3 years 2 months",
    );
  });

  it("says when a target is past the 50-year search", () => {
    // 500,000 / 25 = 20,000 months with no rate, past 600 months.
    expect(
      depositOutcomeText(values({ targetDeposit: 500_000, monthlySaving: 25, startingAmount: 0 })),
    ).toBe("This estimate does not reach your target within 50 years.");
  });

  it("says the target is not reached with no monthly saving", () => {
    for (const monthlySaving of [null, 0]) {
      expect(depositOutcomeText(values({ targetDeposit: 20_000, monthlySaving }))).toBe(
        "With no monthly saving, this target is not reached in this estimate.",
      );
    }
  });
});

describe("defaults and ranges", () => {
  it("opens on the next round £5,000 above the starting amount", () => {
    expect(defaultDepositTarget(3200)).toBe(5000);
    expect(defaultDepositTarget(5000)).toBe(10_000);
    expect(defaultDepositTarget(null)).toBe(5000);
  });

  it("reaches £500,000 and £10,000 a month, or twice a saved figure when that is higher", () => {
    // About £30,000 saved and £2,000 a month once capped the sliders at £60,000 and £4,000.
    const ranges = depositRanges(values({ startingAmount: 30_000, monthlySaving: 2000 }));
    expect(ranges.target.max).toBe(500_000);
    expect(ranges.monthly.max).toBe(10_000);
    const rich = depositRanges(values({ startingAmount: 400_000, monthlySaving: 8000 }));
    expect(rich.target.max).toBeGreaterThanOrEqual(800_000);
    expect(rich.monthly.max).toBeGreaterThanOrEqual(16_000);
  });

  it("keeps small amounts precise: £100 target steps to £5,000, £25 monthly steps to £2,000", () => {
    const target = sliderStops(0, SAVINGS_TARGET_MAX, SAVINGS_TARGET_BANDS);
    expect(target.slice(0, 3)).toEqual([0, 100, 200]);
    expect(target).toContain(5250);
    expect(target).toContain(21_000);
    expect(target).toContain(105_000);
    expect(target.at(-1)).toBe(500_000);
    expect(target).toHaveLength(271);
    const monthly = sliderStops(0, SAVINGS_MONTHLY_MAX, SAVINGS_MONTHLY_BANDS);
    expect(monthly.slice(0, 2)).toEqual([0, 25]);
    expect(monthly).toContain(2000);
    expect(monthly).toContain(2100);
    expect(monthly.at(-1)).toBe(10_000);
  });

  it("names the month a target is met in en-GB", () => {
    expect(reachedByMonth(new Date(2026, 10, 14), 6)).toBe("May 2027");
  });
});

function Harness({
  initial,
  onChange,
  annualRate = null,
}: {
  initial: DepositTimelineValues;
  onChange?: () => void;
  annualRate?: number | null;
}) {
  const [state, setState] = useState(initial);
  return (
    <DepositTimeline
      annualRate={annualRate}
      saved={initial}
      today={new Date(2026, 10, 14)}
      values={state}
      onChange={(key, value) => {
        onChange?.();
        setState((prev) => ({ ...prev, [key]: value }));
      }}
    />
  );
}

describe("<DepositTimeline />", () => {
  it("shows one result card with one row and one sentence, and updates as a slider moves", () => {
    const onChange = vi.fn();
    render(<Harness initial={values({ targetDeposit: 6000 })} onChange={onChange} />);
    expect(screen.getByTestId("deposit-timeline-outcome").textContent).toBe("3 months");
    expect(screen.getByText(DEPOSIT.outcomeLabelWithInterest)).toBeDefined();
    expect(screen.getByText("Reached by").nextElementSibling?.textContent).toBe("Feb 2027");
    // No account rate: the note says no interest is included.
    expect(
      screen.getByText("Still to save: £1,000. No interest is included, as no account has a rate."),
    ).toBeDefined();
    fireEvent.change(screen.getByLabelText("Target amount input"), { target: { value: "20000" } });
    expect(onChange).toHaveBeenCalled();
    expect(screen.getByTestId("deposit-timeline-outcome").textContent).toBe("3 years 2 months");
    // The tool starts from the saved total, which the zone already states: two sliders only.
    expect(screen.queryByLabelText("Starting amount")).toBeNull();
    expect(screen.getAllByRole("slider")).toHaveLength(2);
    // The owner's 20 December 2026 label: no "not counting interest".
    expect(screen.queryByText(/not counting interest/)).toBeNull();
  });

  it("adds interest at the accounts' rate, says the rate and explains the figure (S7)", () => {
    render(<Harness annualRate={4} initial={values({ targetDeposit: 20_000 })} />);
    // Worked above: 35 months at 4%, 2 years 11 months.
    expect(screen.getByTestId("deposit-timeline-outcome").textContent).toBe("2 years 11 months");
    expect(
      screen.getByText("Still to save: £15,000. Includes interest at 4% a year."),
    ).toBeDefined();
    // The result card's info button sits in its top right corner, titled with the label.
    const info = screen.getByRole("button", { name: `About ${DEPOSIT.outcomeLabelWithInterest}` });
    expect(info.parentElement?.previousElementSibling?.textContent).toBe("Time to your target");
  });

  it("states the reached and not-reachable cases in words", () => {
    render(<Harness initial={values({ targetDeposit: 4000 })} />);
    expect(screen.getByTestId("deposit-timeline-outcome").textContent).toBe(
      "Your starting amount already meets this target.",
    );
  });
});

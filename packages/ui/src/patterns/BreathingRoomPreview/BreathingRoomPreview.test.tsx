import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { BreathingRoomPreview } from "./BreathingRoomPreview";
import {
  BREATHING_ROOM_DESCRIPTION,
  breathingRoomPhrase,
  breathingRoomValue,
  formatBreathingRoomMonths,
} from "./BreathingRoomPreview.wording";

// Worked by hand from the persona fixtures (packages/finance-engine/src/picture/__fixtures__/personas):
// renter (sam.ts): liquid cash 1,850 current + 4,200 cash ISA = 6,050; essentials 850 rent
//   + 120 bills + 220 groceries + 90 travel = 1,280 a month; 6,050 / 1,280 = 4.73, stored as 4.7,
//   shown to the nearest half month as 4.5.
// homeowner (homeowner.ts): liquid cash 21,000; essentials 1,050 mortgage + 330 council tax and
//   energy + 400 groceries = 1,780, plus the larger of the card and loan minimums (60 + 220 = 280)
//   and the 280 debt budget row, so the 280 counts once: 2,060 a month; 21,000 / 2,060 = 10.19,
//   stored as 10.2, shown as 10 months.
const EXPECTED = {
  renter: { value: "About 4.5 months", essentials: "£1,280 a month", savings: "£6,050" },
  homeowner: { value: "About 10 months", essentials: "£2,060 a month", savings: "£21,000" },
} as const;

describe("breathing room wording", () => {
  it("always says About, to the nearest half month with the right plural", () => {
    expect(breathingRoomValue(1.5)).toBe("About 1.5 months");
    expect(breathingRoomValue(1)).toBe("About 1 month");
    // 6.4 is nearer 6.5 than 6.
    expect(breathingRoomValue(6.4)).toBe("About 6.5 months");
    expect(breathingRoomValue(0)).toBe("About 0 months");
    expect(breathingRoomValue(130)).toBe("More than 10 years");
    expect(breathingRoomPhrase(4.7)).toBe("about 4.5 months");
  });

  it("words a bare figure without About", () => {
    // 13 months is one year and one month.
    expect(formatBreathingRoomMonths(13)).toBe("1 year 1 month");
    expect(formatBreathingRoomMonths(1)).toBe("1 month");
  });

  it("words a figure that rounds to 1 as one month", () => {
    expect(breathingRoomValue(1.04)).toBe("About 1 month");
    expect(breathingRoomValue(0.96)).toBe("About 1 month");
    // 1.06 is 1.1 to one decimal place, nearer 1 than 1.5.
    expect(breathingRoomValue(1.06)).toBe("About 1 month");
    expect(breathingRoomValue(1.3)).toBe("About 1.5 months");
  });
});

describe("BreathingRoomPreview", () => {
  it.each(["renter", "homeowner"] as const)(
    "shows the %s household's saved breathing room from the engine",
    (household) => {
      const expected = EXPECTED[household];
      render(<BreathingRoomPreview household={household} id="test-br" />);

      expect(screen.getByRole("heading", { name: "Estimate a change" })).toBeDefined();
      expect(screen.getByText("Breathing room")).toBeDefined();
      expect(screen.getByText(expected.value)).toBeDefined();
      expect(screen.getByText(BREATHING_ROOM_DESCRIPTION)).toBeDefined();
      expect(screen.getByTestId("test-br-essentials").textContent).toBe(expected.essentials);
      expect(screen.getByTestId("test-br-savings").textContent).toBe(expected.savings);
      expect(screen.queryByTestId("test-br-delta")).toBeNull();
    },
  );

  it("models a change to savings and resets to the saved figures", () => {
    render(<BreathingRoomPreview household="renter" id="test-br" />);

    fireEvent.change(screen.getByLabelText("Change in emergency savings"), {
      target: { value: "2000" },
    });

    // 6,050 + 2,000 = 8,050; 8,050 / 1,280 = 6.29, stored 6.3, shown 6.5: 2 more than the shown
    // 4.5.
    expect(screen.getByTestId("test-br-savings").textContent).toBe("£8,050");
    expect(screen.getByTestId("test-br-delta").textContent).toBe(
      "+2 months compared to saved figures",
    );

    fireEvent.click(screen.getByRole("button", { name: "Reset to saved figures" }));
    expect(screen.getByText(EXPECTED.renter.value)).toBeDefined();
    expect(screen.queryByTestId("test-br-delta")).toBeNull();
  });
});

const spending = () => screen.getByLabelText("Change in monthly essential spending");

const savings = () => screen.getByLabelText("Change in emergency savings");

const delta = () => screen.getByTestId("test-br-delta").textContent;

describe("BreathingRoomPreview modelling", () => {
  it("models a change to spending alone, and resets it", () => {
    render(<BreathingRoomPreview household="renter" id="test-br" />);
    fireEvent.change(spending(), { target: { value: "300" } });
    // Essentials 1,280 + 300 = 1,580; 6,050 / 1,580 = 3.83, stored 3.8, shown 4; the saved 4.73
    // is 4.7, shown 4.5, so 0.5 fewer.
    expect(screen.getByTestId("test-br-essentials").textContent).toBe("£1,580 a month");
    expect(delta()).toMatch(/^[-−]0\.5 months compared to saved figures$/);
    fireEvent.click(screen.getByRole("button", { name: "Reset to saved figures" }));
    expect(screen.getByTestId("test-br-essentials").textContent).toBe("£1,280 a month");
  });

  it("can lower spending by up to £500", () => {
    render(<BreathingRoomPreview household="renter" id="test-br" />);
    fireEvent.change(spending(), { target: { value: "-500" } });
    // The difference is between the shown figures: saved 6,050 / 1,280 = 4.73, stored 4.7,
    // shown 4.5. 1,280 - 500 = 780 a month; 6,050 / 780 = 7.76, stored 7.8, shown 8; 3.5 more.
    expect(delta()).toBe("+3.5 months compared to saved figures");
  });

  it("says one month, not months, for a change of exactly one", () => {
    render(<BreathingRoomPreview household="renter" id="test-br" />);
    fireEvent.change(savings(), { target: { value: "1300" } });
    // 6,050 + 1,300 = 7,350; 7,350 / 1,280 = 5.74, stored 5.7, shown 5.5; 5.5 - 4.5 = 1 more.
    expect(delta()).toBe("+1 month compared to saved figures");
  });

  it("says there is no change when the change rounds to none", () => {
    render(<BreathingRoomPreview household="renter" id="test-br" />);
    fireEvent.change(savings(), { target: { value: "-50" } });
    // 6,050 - 50 = 6,000; 6,000 / 1,280 = 4.69, stored 4.7, shown 4.5, the same as the saved.
    expect(delta()).toBe("No change compared to saved figures");
  });
});

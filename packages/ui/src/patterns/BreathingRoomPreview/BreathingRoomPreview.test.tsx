import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { BreathingRoomPreview } from "./BreathingRoomPreview";
import {
  BREATHING_ROOM_DESCRIPTION,
  breathingRoomPhrase,
  breathingRoomValue,
  formatBreathingRoomMonths,
} from "./BreathingRoomPreview.wording";

// Worked by hand from the sample households (packages/finance-engine/src/sample-households/):
// renter (renter.ts): liquid cash 1,500 current + 8,500 cash ISA = 10,000; essentials 850 rent
//   + 260 bills + 280 groceries = 1,390, plus the 40 card minimum, which the 40 card payment row
//   matches, so it counts once: 1,430 a month; 10,000 / 1,430 = 6.99, stored as 7, shown as 7.
// homeowner (homeowner.ts): liquid cash 5,000; essentials 800 mortgage + 280 council tax and
//   energy + 300 groceries = 1,380, plus the larger of the card and loan minimums (40 + 150 = 190)
//   and the 190 debt budget row, so the 190 counts once: 1,570 a month; 5,000 / 1,570 = 3.18,
//   stored as 3.2, shown to the nearest half month as 3.
const EXPECTED = {
  renter: { value: "About 7 months", essentials: "£1,430 a month", savings: "£10,000" },
  homeowner: { value: "About 3 months", essentials: "£1,570 a month", savings: "£5,000" },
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

    // 10,000 + 2,000 = 12,000; 12,000 / 1,430 = 8.39, stored 8.4, shown 8.5: 1.5 more than the
    // shown 7.
    expect(screen.getByTestId("test-br-savings").textContent).toBe("£12,000");
    expect(screen.getByTestId("test-br-delta").textContent).toBe(
      "+1.5 months compared to saved figures",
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
    // Essentials 1,430 + 300 = 1,730; 10,000 / 1,730 = 5.78, stored 5.8, shown 6; the saved 6.99
    // is 7, shown 7, so 1 fewer.
    expect(screen.getByTestId("test-br-essentials").textContent).toBe("£1,730 a month");
    expect(delta()).toMatch(/^[-−]1 month compared to saved figures$/);
    fireEvent.click(screen.getByRole("button", { name: "Reset to saved figures" }));
    expect(screen.getByTestId("test-br-essentials").textContent).toBe("£1,430 a month");
  });

  it("can lower spending by up to £500", () => {
    render(<BreathingRoomPreview household="renter" id="test-br" />);
    fireEvent.change(spending(), { target: { value: "-500" } });
    // The difference is between the shown figures: saved 10,000 / 1,430 = 6.99, stored 7, shown
    // 7. 1,430 - 500 = 930 a month; 10,000 / 930 = 10.75, stored 10.8, shown 11; 4 more.
    expect(delta()).toBe("+4 months compared to saved figures");
  });

  it("says one month, not months, for a change of exactly one", () => {
    render(<BreathingRoomPreview household="renter" id="test-br" />);
    fireEvent.change(savings(), { target: { value: "1500" } });
    // 10,000 + 1,500 = 11,500; 11,500 / 1,430 = 8.04, stored 8, shown 8; 8 - 7 = 1 more.
    expect(delta()).toBe("+1 month compared to saved figures");
  });

  it("says there is no change when the change rounds to none", () => {
    render(<BreathingRoomPreview household="renter" id="test-br" />);
    fireEvent.change(savings(), { target: { value: "-50" } });
    // 10,000 - 50 = 9,950; 9,950 / 1,430 = 6.96, stored 7, shown 7, the same as the saved.
    expect(delta()).toBe("No change compared to saved figures");
  });
});

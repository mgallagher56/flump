import type { UkPropertyTaxJurisdiction } from "@flump/finance-engine/mortgage-estimates";
import { act, fireEvent, render, screen, userEvent, within } from "@testing-library/react-native";
import { useState } from "react";
import { AccessibilityInfo } from "react-native";
import { AtPageWidth, styleOf } from "../../testing/pageLayout";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { StampDutyEstimate } from "./StampDutyEstimate";
import type { StampDutyEstimateProps } from "./StampDutyEstimate";
import { stampDutyEstimateStates } from "./StampDutyEstimate.states";

const draw = (props: StampDutyEstimateProps) =>
  render(
    <ThemeProvider scheme="light">
      <StampDutyEstimate {...props} />
    </ThemeProvider>,
  );

/** The section with its answers fed back as the screen keeps them, each price kept in `prices`. */
function Fed({ prices }: { prices: Array<number | null> }) {
  const [price, setPrice] = useState<number | null>(null);
  const [place, setPlace] = useState<UkPropertyTaxJurisdiction | null>(null);
  const [ftb, setFtb] = useState<boolean | null>(null);
  return (
    <StampDutyEstimate
      {...stampDutyEstimateStates.empty}
      propertyPriceGbp={price}
      jurisdiction={place}
      allFirstTimeBuyersMainHome={ftb}
      onPropertyPriceChange={(value) => {
        prices.push(value);
        setPrice(value);
      }}
      onJurisdictionChange={setPlace}
      onAllFirstTimeBuyersMainHomeChange={setFtb}
    />
  );
}

const figure = (): string => String(screen.getByTestId("stamp-duty-figure").props.children);

const fedAt = (width: number | null) => (
  <AtPageWidth width={width}>
    <Fed prices={[]} />
  </AtPageWidth>
);

describe("StampDutyEstimate", () => {
  it("starts closed behind web's words, and opens to the price, the place and the prompt", async () => {
    await draw(stampDutyEstimateStates.closed);
    expect(screen.getByText("Stamp duty estimate")).toBeOnTheScreen();
    expect(screen.queryByLabelText("Property price")).toBeNull();
    await userEvent.setup().press(screen.getByTestId("stamp-duty-toggle"));
    expect(screen.getByLabelText("Property price")).toHaveDisplayValue("");
    expect(screen.getByLabelText("Where is the property?")).toBeOnTheScreen();
    expect(screen.getByText("Enter a property price to see an estimate.")).toBeOnTheScreen();
    expect(
      screen.getByText(
        "This is for a main home where no buyer owns another home. Higher rates for additional homes and for buyers who are not UK residents are not included.",
      ),
    ).toBeOnTheScreen();
  });

  it("the place is never prefilled: no option is chosen, and no figure shows until one is", async () => {
    await draw(stampDutyEstimateStates.noPlace);
    for (const name of ["England or Northern Ireland", "Scotland", "Wales"]) {
      expect(screen.getByRole("radio", { name })).not.toBeChecked();
    }
    expect(screen.getByText("Choose where the property is to see an estimate.")).toBeOnTheScreen();
    expect(screen.queryByTestId("stamp-duty-figure")).toBeNull();
  });

  it("asks the first-time buyer question where the regime has a relief, and waits for it", async () => {
    await draw(stampDutyEstimateStates.askFirstTimeBuyer);
    expect(
      screen.getByLabelText(
        "Are all the buyers first-time buyers, buying this as their main home?",
      ),
    ).toBeOnTheScreen();
    expect(
      screen.getByText("A first-time buyer has never owned a home, in the UK or anywhere else."),
    ).toBeOnTheScreen();
    expect(screen.getByRole("radio", { name: "Yes" })).not.toBeChecked();
    expect(screen.getByRole("radio", { name: "No" })).not.toBeChecked();
    expect(
      screen.getByText("Answer the first-time buyer question to see an estimate."),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId("stamp-duty-figure")).toBeNull();
  });

  it("England, not first-time buyers: stamp duty, with the two dates", async () => {
    await draw(stampDutyEstimateStates.england);
    // By hand, SDLT from 1 April 2025 on £300,000: 0% to £125,000, 2% of £125,000 (£2,500), 5% of
    // £50,000 (£2,500): £5,000.
    expect(figure()).toBe("Estimated stamp duty: ~£5,000");
    expect(screen.getByTestId("stamp-duty-dates").props.children).toBe(
      "Rates in effect from 1 April 2025. Sources checked on 22 November 2026.",
    );
  });

  it("Scotland shows its tax's own name, with first-time buyer relief", async () => {
    await draw(stampDutyEstimateStates.scotland);
    // By hand, LBTT on £300,000 for first-time buyers: 0% to £175,000, 2% of £75,000 (£1,500),
    // 5% of £50,000 (£2,500): £4,000.
    expect(figure()).toBe("Estimated Land and Buildings Transaction Tax: ~£4,000");
    expect(screen.queryByText(/stamp duty:/)).toBeNull();
  });

  it("Wales shows its tax's own name, and asks no first-time buyer question", async () => {
    await draw(stampDutyEstimateStates.wales);
    // By hand, LTT on £300,000: 0% to £225,000, 6% of £75,000: £4,500.
    expect(figure()).toBe("Estimated Land Transaction Tax: ~£4,500");
    expect(screen.queryByRole("radio", { name: "Yes" })).toBeNull();
  });

  it("with the loan tool's price: the basis line and no price field", async () => {
    await draw(stampDutyEstimateStates.fromEstimate);
    expect(
      screen.getByText(
        "Stamp duty is worked out on the property price in your estimate above and comes off your deposit with other buying costs.",
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByLabelText("Property price")).toBeNull();
    // By hand: £300,000 to spend on price and tax. At £295,239 SDLT is £2,500 plus 5% of £45,239
    // (£2,261.95, floored to £2,261): £4,761, and 295,239 + 4,761 = 300,000.
    expect(figure()).toBe("Estimated stamp duty: ~£4,761");
    expect(screen.queryByTestId("stamp-duty-short")).toBeNull();
  });

  it("a deposit short of the tax says so, with the tax at a price equal to the loan", async () => {
    await draw(stampDutyEstimateStates.depositShort);
    // By hand: SDLT on £250,000 is 2% of £125,000: £2,500, more than the £1,000 deposit.
    expect(figure()).toBe("Estimated stamp duty: ~£2,500");
    expect(screen.getByTestId("stamp-duty-short").props.children).toBe(
      "Your deposit, less other buying costs, does not cover this, so no property price is shown.",
    );
  });

  it("no figure where the engine gives none: web's prompt in its place, never £0", async () => {
    await draw(stampDutyEstimateStates.noRate);
    expect(
      screen.getByText(
        "No default rate fits once the tax comes off your deposit. Enter an interest rate to see an estimate.",
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId("stamp-duty-figure")).toBeNull();
    expect(screen.queryByText(/£0/)).toBeNull();
  });

  it("a typed price fed back is never rewritten while typing, and the place gives the figure", async () => {
    jest.useFakeTimers();
    const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
    const prices: Array<number | null> = [];
    await render(
      <ThemeProvider scheme="light">
        <Fed prices={prices} />
      </ThemeProvider>,
    );
    const u = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    await u.type(screen.getByLabelText("Property price"), "300000");
    expect(screen.getByLabelText("Property price")).toHaveDisplayValue("300,000");
    expect(prices.at(-1)).toBe(300_000);
    await u.press(screen.getByRole("radio", { name: "Wales" }));
    expect(screen.getByRole("radio", { name: "Wales" })).toBeChecked();
    expect(figure()).toBe("Estimated Land Transaction Tax: ~£4,500");
    await act(async () => jest.advanceTimersByTimeAsync(1000));
    expect(announce).toHaveBeenLastCalledWith(
      "Illustration: Estimated Land Transaction Tax ~£4,500",
    );
    announce.mockRestore();
    jest.useRealTimers();
  });

  it("holds at 200% text", async () => {
    await expectHoldsAtDoubleText(<StampDutyEstimate {...stampDutyEstimateStates.england} />);
  });

  describe("on a wide page (tablet plan, piece 3)", () => {
    it("from 840 the price and questions in 5 twelfths beside the figure; stacked 16 apart under it", async () => {
      await render(fedAt(null));
      expect(styleOf("stamp-duty-split").flexDirection).toBeUndefined();
      expect(styleOf("stamp-duty-split").gap).toBe(16);
      expect(styleOf("stamp-duty-split-controls").gap).toBe(16);
      expect(styleOf("stamp-duty-panel").paddingTop).toBe(12);
      await screen.rerender(fedAt(839));
      expect(styleOf("stamp-duty-split").flexDirection).toBeUndefined();
      await screen.rerender(fedAt(840));
      expect(styleOf("stamp-duty-split")).toMatchObject({ flexDirection: "row", gap: 24 });
      expect(styleOf("stamp-duty-split-controls")).toMatchObject({ flexGrow: 5 });
      expect(styleOf("stamp-duty-split-results")).toMatchObject({ flexGrow: 7 });
      const controls = within(screen.getByTestId("stamp-duty-split-controls"));
      expect(controls.getByLabelText("Property price")).toBeOnTheScreen();
      expect(controls.getByLabelText("Where is the property?")).toBeOnTheScreen();
      expect(
        within(screen.getByTestId("stamp-duty-split-results")).getByTestId("stamp-duty-empty"),
      ).toBeOnTheScreen();
    });

    it("keeps the typed price as the page turns across 840", async () => {
      await render(fedAt(839));
      const price = screen.getByLabelText("Property price");
      await fireEvent.changeText(price, "300000");
      await screen.rerender(fedAt(840));
      expect(styleOf("stamp-duty-split").flexDirection).toBe("row");
      expect(screen.getByLabelText("Property price")).toBe(price);
      expect(price).toHaveDisplayValue("300000");
      await screen.rerender(fedAt(839));
      expect(screen.getByLabelText("Property price")).toBe(price);
    });
  });
});

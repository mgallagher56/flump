import { render, screen } from "@testing-library/react-native";
import { StyleSheet, View } from "react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { expectWholeWords } from "../../testing/wholeWords";
import { HideAmountsContext } from "../../theme/hideAmounts";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { PlanLine } from "./PlanLine";
import { planLineStates } from "./PlanLine.states";

describe("PlanLine", () => {
  it("is read as one item, its note last", async () => {
    await render(
      <ThemeProvider scheme="light">
        <PlanLine {...planLineStates.withNote} />
      </ThemeProvider>,
    );
    expect(screen.getByLabelText("Car insurance, £600, Bills")).toBeOnTheScreen();
  });

  it("masks its amount, drawn and read, where amounts are hidden", async () => {
    await render(
      <ThemeProvider scheme="light">
        <HideAmountsContext.Provider value={{ hidden: true }}>
          <PlanLine {...planLineStates.withNote} />
        </HideAmountsContext.Provider>
      </ThemeProvider>,
    );
    expect(screen.getByLabelText("Car insurance, Hidden, Bills")).toBeOnTheScreen();
    expect(screen.queryByText("£600")).toBeNull();
  });

  it("keeps an amount in one piece at large text, its control beside the words and amount", async () => {
    await render(
      <ThemeProvider scheme="light" textScale={3}>
        <PlanLine {...planLineStates.withNote} figure="£40,800.00" end={<View testID="arrow" />} />
      </ThemeProvider>,
    );
    await expectWholeWords(() => screen.getByText("£40,800.00"), 2 / 3);
    const row = screen.getByTestId("arrow").parent;
    expect(StyleSheet.flatten(row?.props.style)).toMatchObject({
      flexDirection: "row",
      alignItems: "center",
    });
    expect(row?.children).toHaveLength(2);
  });

  it.each(Object.entries(planLineStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<PlanLine {...props} />);
  });
});

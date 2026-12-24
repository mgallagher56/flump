import { render, screen } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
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

  it.each(Object.entries(planLineStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<PlanLine {...props} />);
  });
});

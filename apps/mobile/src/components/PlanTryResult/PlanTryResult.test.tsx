import { render, screen } from "@testing-library/react-native";
import { HideAmountsContext } from "../../theme/hideAmounts";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { PlanTryResult } from "./PlanTryResult";
import { planTryResultStates } from "./PlanTryResult.states";

describe("PlanTryResult", () => {
  it("labels both sentences an illustration", async () => {
    await render(
      <ThemeProvider>
        <PlanTryResult {...planTryResultStates.setAside} />
      </ThemeProvider>,
    );
    expect(screen.getByText("Illustration")).toBeOnTheScreen();
    expect(screen.getAllByText(/£/)).toHaveLength(2);
  });

  it("draws nothing before there is a result", async () => {
    await render(
      <ThemeProvider>
        <PlanTryResult words={[]} />
      </ThemeProvider>,
    );
    expect(screen.queryByTestId("plan-try-result")).toBeNull();
  });

  it("hides and does not speak its amounts where amounts are hidden", async () => {
    await render(
      <ThemeProvider>
        <HideAmountsContext.Provider value={{ hidden: true }}>
          <PlanTryResult {...planTryResultStates.leftOver} />
        </HideAmountsContext.Provider>
      </ThemeProvider>,
    );
    expect(screen.queryByText(/£\d/)).toBeNull();
    expect(screen.queryByLabelText(/£\d/)).toBeNull();
  });
});

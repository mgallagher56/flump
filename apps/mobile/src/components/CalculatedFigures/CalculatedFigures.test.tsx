import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { CalculatedFigures } from "./CalculatedFigures";
import type { CalculatedFiguresProps } from "./CalculatedFigures";
import { calculatedFiguresStates } from "./CalculatedFigures.states";

const draw = (props: CalculatedFiguresProps) =>
  render(
    <ThemeProvider scheme="light">
      <CalculatedFigures {...props} />
    </ThemeProvider>,
  );

describe("CalculatedFigures", () => {
  it("shows each figure to the penny, a savings one as the person's share", async () => {
    await draw(calculatedFiguresStates.mortgageAndSavings);
    expect(
      screen.getByLabelText("Estimated mortgage interest for 2026/27: £6,750.00"),
    ).toBeOnTheScreen();
    expect(
      screen.getByLabelText("Estimated savings interest for 2026/27: £785.70 (your share)"),
    ).toBeOnTheScreen();
  });

  it("adds a figure only when asked, naming the account on its button", async () => {
    const onAdd = jest.fn();
    await draw({ ...calculatedFiguresStates.mortgageAndSavings, onAdd });
    expect(onAdd).not.toHaveBeenCalled();
    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: "Add this estimate as a record: Easy access" }));
    expect(onAdd.mock.calls).toEqual([[calculatedFiguresStates.mortgageAndSavings.offers[1]]]);
  });

  it("offers rate dates on an open mortgage only", async () => {
    const onEditRateDates = jest.fn();
    await draw({ ...calculatedFiguresStates.mortgageAndSavings, onEditRateDates });
    expect(screen.queryByRole("button", { name: "Set rate dates: Easy access" })).toBeNull();
    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: "Set rate dates: Flat 2 mortgage" }));
    expect(onEditRateDates).toHaveBeenCalledTimes(1);
    await screen.unmount();
    const [mortgage] = calculatedFiguresStates.mortgageAndSavings.offers;
    await draw({
      ...calculatedFiguresStates.mortgageAndSavings,
      offers: [{ ...mortgage!, closed: true }],
    });
    expect(screen.queryByRole("button", { name: /rate dates/ })).toBeNull();
  });

  it("keeps the rate dates of a mortgage with no estimate, and says why there is none", async () => {
    await draw(calculatedFiguresStates.rateDatesOnly);
    expect(screen.getByText(/is already recorded for this mortgage/)).toBeOnTheScreen();
    expect(screen.getByText(/There is no interest estimate for 2026\/27 yet/)).toBeOnTheScreen();
    expect(screen.getAllByRole("button", { name: /^Set rate dates: / })).toHaveLength(2);
    expect(screen.queryByText(/£/)).toBeNull();
  });

  it("holds the other buttons while one figure is being added", async () => {
    const onAdd = jest.fn();
    await draw({ ...calculatedFiguresStates.adding, onAdd });
    const user = userEvent.setup();
    await user.press(screen.getByTestId("calculated-figures-m1-add"));
    await user.press(screen.getByTestId("calculated-figures-s1-add"));
    expect(onAdd).not.toHaveBeenCalled();
  });

  it("draws nothing with nothing to offer", async () => {
    await draw(calculatedFiguresStates.nothing);
    expect(screen.queryByTestId("calculated-figures")).toBeNull();
  });

  it("holds at double text", async () => {
    await expectHoldsAtDoubleText(
      <CalculatedFigures {...calculatedFiguresStates.mortgageAndSavings} />,
    );
  });
});

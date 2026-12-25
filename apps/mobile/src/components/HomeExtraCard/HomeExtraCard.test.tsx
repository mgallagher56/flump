import { fireEvent, render, screen } from "@testing-library/react-native";
import { asElement } from "../../testing/hostTree";
import { viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { HideAmountsContext } from "../../theme/hideAmounts";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { HomeExtraCard } from "./HomeExtraCard";
import type { HomeExtraCardProps } from "./HomeExtraCard";
import { homeExtraCardStates as states } from "./HomeExtraCard.states";

const HIDDEN = { includeHiddenElements: true } as const;

const draw = (props: HomeExtraCardProps, hidden = false) =>
  render(
    <ThemeProvider scheme="light">
      <HideAmountsContext.Provider value={{ hidden }}>
        <HomeExtraCard {...props} />
      </HideAmountsContext.Provider>
    </ThemeProvider>,
  );

describe("HomeExtraCard", () => {
  it("shows its figure and rows, each read as one, and opens its page", async () => {
    const onOpen = jest.fn();
    await draw({ ...states.rows, onOpen });
    expect(screen.getByLabelText("Due in the next 30 days, £1,120")).toBeOnTheScreen();
    expect(screen.getByLabelText("Rent, £950")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("link", { name: "Open budget" }));
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it("draws how far along a goal is, which its words already say", async () => {
    await draw(states.progress);
    expect(screen.getByTestId("home-extra-card-progress", HIDDEN)).toBeOnTheScreen();
    expect(screen.queryByTestId("home-extra-card-progress")).toBeNull();
  });

  it("its bar is a share of the card, so it follows the card to a new width", async () => {
    await draw(states.progress);
    const [track, done] = screen
      .getByTestId("home-extra-card-progress", HIDDEN)
      .children.map(asElement);
    expect(viewStyle(track?.props.style)).toMatchObject({ left: 0, right: 0 });
    expect(viewStyle(done?.props.style).width).toBe("25%");
  });

  it("with amounts hidden, shows no amount in its figure, line, rows or drawing", async () => {
    await draw(states.rows, true);
    expect(screen.queryAllByText(/£\d|3 payments/, HIDDEN)).toHaveLength(0);
    expect(screen.queryAllByLabelText(/£\d/, HIDDEN)).toHaveLength(0);
    expect(screen.getAllByText(states.rows.view.label, { exact: false })).toHaveLength(1);
    await screen.unmount();
    await draw(states.progress, true);
    expect(screen.queryByTestId("home-extra-card-progress", HIDDEN)).toBeNull();
    expect(screen.queryAllByText(/£\d/, HIDDEN)).toHaveLength(0);
  });

  it("a length of time stays readable with amounts hidden", async () => {
    await draw(states.time, true);
    expect(screen.getByText("4 months")).toBeOnTheScreen();
    expect(screen.getByText("At what you spend now")).toBeOnTheScreen();
  });

  it("holds at 200% text", async () => {
    await expectHoldsAtDoubleText(<HomeExtraCard {...states.rows} />);
  });
});

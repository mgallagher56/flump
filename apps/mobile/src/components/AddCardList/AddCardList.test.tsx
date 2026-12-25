import { fireEvent, render, screen } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { HideAmountsContext } from "../../theme/hideAmounts";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { AddCardList } from "./AddCardList";
import type { AddCardListProps } from "./AddCardList";
import { addCardListStates as states } from "./AddCardList.states";

const draw = (props: AddCardListProps, hidden = false) =>
  render(
    <ThemeProvider scheme="light">
      <HideAmountsContext.Provider value={{ hidden }}>
        <AddCardList {...props} />
      </HideAmountsContext.Provider>
    </ThemeProvider>,
  );

describe("AddCardList", () => {
  it("offers each card with its own figure, ticked when it is on Home", async () => {
    const onCard = jest.fn();
    await draw({ ...states.first, onCard });
    const leftOver = screen.getByRole("checkbox", { name: /^Left over\. £815\./ });
    expect(leftOver).not.toBeChecked();
    expect(screen.getByTestId("add-card-nextDates")).toBeChecked();
    await fireEvent.press(leftOver);
    expect(onCard).toHaveBeenLastCalledWith({
      key: "leftOver",
      name: "Left over",
      isOnHome: false,
    });
    await fireEvent.press(screen.getByTestId("add-card-nextDates"));
    expect(onCard).toHaveBeenLastCalledWith({
      key: "nextDates",
      name: "Next dates",
      isOnHome: true,
    });
  });

  it("a card with no figure says what it needs, and wears no estimate badge", async () => {
    await draw(states.first);
    expect(screen.getByText("This shows on Home once you add figures for it.")).toBeOnTheScreen();
    expect(screen.queryByText("Estimate")).toBeNull();
  });

  it("with amounts hidden, masks the amounts and leaves a length of time readable", async () => {
    await draw(states.first, true);
    expect(screen.queryByText(/815/)).toBeNull();
    expect(screen.getByRole("checkbox", { name: /^Left over\. Hidden\./ })).toBeOnTheScreen();
    expect(screen.getByText("9 days")).toBeOnTheScreen();
  });

  it("names a later list with a heading", async () => {
    await draw(states.withHeading);
    expect(screen.getByRole("header", { name: "Follow one account" })).toBeOnTheScreen();
  });

  it("holds at 200% text", async () => {
    await expectHoldsAtDoubleText(<AddCardList {...states.withHeading} />);
  });
});

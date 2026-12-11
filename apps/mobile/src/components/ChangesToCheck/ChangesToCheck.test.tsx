import { fireEvent, render, screen } from "@testing-library/react-native";
import { OFFLINE_EDITS } from "../../copy/offline";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { ChangesToCheck } from "./ChangesToCheck";
import type { ChangesToCheckProps } from "./ChangesToCheck";
import { changesToCheckStates } from "./ChangesToCheck.states";

function ui(props: ChangesToCheckProps) {
  return (
    <ThemeProvider scheme="light">
      <ChangesToCheck {...props} />
    </ThemeProvider>
  );
}

async function show(props: ChangesToCheckProps) {
  await render(ui(props));
}

function clashWith(keepMine: () => void, keepTheirs: () => void): ChangesToCheckProps {
  return {
    items: [
      {
        id: "e1",
        message: OFFLINE_EDITS.clash("Gym"),
        fields: [{ label: "Amount", mine: "£40", theirs: "£38", money: true }],
        actions: [
          { label: OFFLINE_EDITS.keepMine, onPress: keepMine },
          { label: OFFLINE_EDITS.keepTheirs, onPress: keepTheirs },
        ],
      },
    ],
  };
}

beforeAll(async () => {
  await show(changesToCheckStates.clash);
  await screen.unmount();
}, 30_000);

describe("ChangesToCheck", () => {
  it("shows nothing when no change needs the person", async () => {
    await show(changesToCheckStates.none);
    expect(screen.queryByTestId("changes-to-check")).toBeNull();
  });

  it("above the page, says how many changes need a choice and keeps them in the sheet until opened", async () => {
    await show(changesToCheckStates.several);
    expect(screen.getByText(OFFLINE_EDITS.checkTitle)).toBeOnTheScreen();
    expect(screen.getByTestId("changes-to-check-count")).toHaveTextContent(
      OFFLINE_EDITS.toCheck(2),
    );
    expect(screen.queryByTestId("changes-to-check-e2")).toBeNull();
  });

  it("the count says one change when there is one", async () => {
    await show(changesToCheckStates.clash);
    expect(screen.getByTestId("changes-to-check-count")).toHaveTextContent(
      OFFLINE_EDITS.toCheck(1),
    );
  });

  it("the sheet lists every change with its own choices", async () => {
    await show(changesToCheckStates.several);
    await fireEvent.press(screen.getByTestId("changes-to-check-open"));
    expect(screen.getByText(OFFLINE_EDITS.gone("Car loan"))).toBeOnTheScreen();
    expect(screen.getByText(OFFLINE_EDITS.maybeSaved("Swimming"))).toBeOnTheScreen();
    expect(screen.getByTestId("changes-to-check-e2-action-0")).toBeOnTheScreen();
    expect(screen.queryByTestId("changes-to-check-e2-action-1")).toBeNull();
    expect(screen.getByTestId("changes-to-check-e3-action-1")).toBeOnTheScreen();
  });

  it("a clash shows both values, each read out with its side, and the two choices", async () => {
    const keepMine = jest.fn();
    const keepTheirs = jest.fn();
    await show(clashWith(keepMine, keepTheirs));
    await fireEvent.press(screen.getByTestId("changes-to-check-open"));
    expect(screen.getByText(OFFLINE_EDITS.clash("Gym"))).toBeOnTheScreen();
    expect(
      screen.getByLabelText(
        `Amount. ${OFFLINE_EDITS.onThisPhone}: £40. ${OFFLINE_EDITS.savedElsewhere}: £38.`,
      ),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByText(OFFLINE_EDITS.keepTheirs));
    expect(keepTheirs).toHaveBeenCalledTimes(1);
    expect(keepMine).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByText(OFFLINE_EDITS.keepMine));
    expect(keepMine).toHaveBeenCalledTimes(1);
  });

  it("Close shuts the sheet and leaves the count above the page", async () => {
    await show(changesToCheckStates.clash);
    await fireEvent.press(screen.getByTestId("changes-to-check-open"));
    expect(screen.getByTestId("changes-to-check-e1")).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId("changes-to-check-close"));
    expect(screen.queryByTestId("changes-to-check-e1")).toBeNull();
    expect(screen.getByTestId("changes-to-check-count")).toBeOnTheScreen();
  });

  it("the sheet closes on its own once the last change is chosen, and stays shut when another comes", async () => {
    await show(changesToCheckStates.clash);
    await fireEvent.press(screen.getByTestId("changes-to-check-open"));
    await screen.rerender(ui(changesToCheckStates.none));
    expect(screen.queryByTestId("changes-to-check")).toBeNull();
    await screen.rerender(ui(changesToCheckStates.clash));
    expect(screen.getByTestId("changes-to-check-count")).toBeOnTheScreen();
    expect(screen.queryByTestId("changes-to-check-e1")).toBeNull();
  });

  it("inside the offline notice it draws no box of its own", async () => {
    await show({ ...changesToCheckStates.clash, framed: false });
    const framed = screen.getByTestId("changes-to-check");
    await screen.unmount();
    await show(changesToCheckStates.clash);
    expect(screen.getByTestId("changes-to-check").props.style).not.toEqual(framed.props.style);
  });

  it("holds at double text size", async () => {
    await expectHoldsAtDoubleText(<ChangesToCheck {...changesToCheckStates.clash} />);
  });
});

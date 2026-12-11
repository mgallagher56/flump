import { fireEvent, render, screen } from "@testing-library/react-native";
import { OFFLINE_EDITS } from "../../copy/offline";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { ChangesToCheck } from "./ChangesToCheck";
import type { ChangesToCheckProps } from "./ChangesToCheck";
import { changesToCheckStates } from "./ChangesToCheck.states";

async function show(props: ChangesToCheckProps, scheme: "light" | "dark" = "light") {
  await render(
    <ThemeProvider scheme={scheme}>
      <ChangesToCheck {...props} />
    </ThemeProvider>,
  );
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

  it("a clash shows both values, each read out with its side, and the two choices", async () => {
    const keepMine = jest.fn();
    const keepTheirs = jest.fn();
    await show({
      items: [
        {
          id: "e1",
          message: OFFLINE_EDITS.clash("Gym"),
          fields: [{ label: "Amount", mine: "£40", theirs: "£38" }],
          actions: [
            { label: OFFLINE_EDITS.keepMine, onPress: keepMine },
            { label: OFFLINE_EDITS.keepTheirs, onPress: keepTheirs },
          ],
        },
      ],
    });
    expect(screen.getByText(OFFLINE_EDITS.checkTitle)).toBeOnTheScreen();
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

  it("shows the oldest change with its own choices, and counts the rest", async () => {
    await show(changesToCheckStates.several);
    expect(screen.getByTestId("changes-to-check-e2")).toBeOnTheScreen();
    expect(screen.getByText(OFFLINE_EDITS.gone("Car loan"))).toBeOnTheScreen();
    expect(screen.getByTestId("changes-to-check-e2-action-0")).toBeOnTheScreen();
    expect(screen.queryByTestId("changes-to-check-e2-action-1")).toBeNull();
    expect(screen.queryByTestId("changes-to-check-e3")).toBeNull();
    expect(screen.getByTestId("changes-to-check-more")).toHaveTextContent(
      OFFLINE_EDITS.moreToCheck(1),
    );
  });

  it("says nothing of more when there is one", async () => {
    await show(changesToCheckStates.clash);
    expect(screen.queryByTestId("changes-to-check-more")).toBeNull();
  });

  it("holds at double text size", async () => {
    await expectHoldsAtDoubleText(<ChangesToCheck {...changesToCheckStates.clash} />);
  });
});

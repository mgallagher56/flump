import { HOUSEHOLD_CHECK_IN } from "@flump/copy/householdCheckIn";
import { render, screen, userEvent } from "@testing-library/react-native";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { HouseholdMatch } from "./HouseholdMatch";
import { householdMatchStates } from "./HouseholdMatch.states";

const show = async (state: keyof typeof householdMatchStates) => {
  const props = {
    ...householdMatchStates[state],
    onUse: jest.fn(),
    onMatch: jest.fn(),
  };
  await render(
    <ThemeProvider>
      <HouseholdMatch {...props} />
    </ThemeProvider>,
  );
  return props;
};

describe("HouseholdMatch", () => {
  it("offers the matched account's balance, pence and all, and saves nothing itself", async () => {
    const { onUse, onMatch } = await show("matched, with this month's balance");
    expect(screen.getByText("Matched to Joint current")).toBeOnTheScreen();
    await userEvent
      .setup()
      .press(
        screen.getByRole("button", { name: "Use £2,120.50 from your household, Bills account" }),
      );
    expect(onUse).toHaveBeenCalledWith(2120.5);
    expect(onMatch).not.toHaveBeenCalled();
  });

  it("with no balance this month there is no offer, and nothing says so (G4)", async () => {
    await show("matched, no balance this month");
    expect(screen.queryByTestId("check-in-use-shared")).toBeNull();
    expect(screen.getByTestId("check-in-household")).toHaveTextContent(
      "Matched to Joint currentChange match",
    );
  });

  it("matches only when the person chooses, and can remove the match", async () => {
    const user = userEvent.setup();
    const { onMatch } = await show("matched, no balance this month");
    await user.press(screen.getByRole("button", { name: "Change match, Bills account" }));
    await user.press(screen.getByTestId("check-in-match"));
    await user.press(screen.getByTestId("check-in-match-option-none"));
    expect(onMatch).toHaveBeenCalledWith(null);
  });

  it("says when a match was not saved", async () => {
    await show("match refused");
    expect(
      screen.getByText("We could not save the match. Nothing has changed. Try again."),
    ).toBeOnTheScreen();
  });

  it("still says so when nothing is left to match, with no control to try again", async () => {
    await show("not saved, nothing left to match");
    expect(screen.getByText(HOUSEHOLD_CHECK_IN.nothingToMatch)).toBeOnTheScreen();
    expect(screen.queryByRole("button")).toBeNull();
  });
});

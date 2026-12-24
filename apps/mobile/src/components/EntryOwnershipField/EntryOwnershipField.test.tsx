import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { EntryOwnershipField, isShareValid } from "./EntryOwnershipField";
import type { EntryOwnershipFieldProps } from "./EntryOwnershipField";
import { entryOwnershipFieldStates } from "./EntryOwnershipField.states";

const draw = (props: EntryOwnershipFieldProps) =>
  render(
    <ThemeProvider scheme="light">
      <EntryOwnershipField {...props} />
    </ThemeProvider>,
  );

describe("EntryOwnershipField", () => {
  it("asks for the share only of a joint entry, starting at half", async () => {
    const onChange = jest.fn();
    await draw({ ...entryOwnershipFieldStates.sole, onChange });
    expect(screen.queryByLabelText("Your share")).toBeNull();
    await userEvent.setup().press(screen.getByRole("radio", { name: "Joint" }));
    expect(onChange).toHaveBeenCalledWith({ ownership: "joint", sharePercent: 50 });
  });

  it("back to sole takes the share away", async () => {
    const onChange = jest.fn();
    await draw({ ...entryOwnershipFieldStates.joint, onChange });
    await userEvent.setup().press(screen.getByRole("radio", { name: "Sole (yours only)" }));
    expect(onChange).toHaveBeenCalledWith({ ownership: "sole", sharePercent: null });
  });

  it("says what a missing share needs once Save was pressed", async () => {
    await draw(entryOwnershipFieldStates.shareMissing);
    expect(
      screen.getByText("Enter your share as a whole percentage from 1 to 99."),
    ).toBeOnTheScreen();
  });

  it.each([
    [null, false],
    [0, false],
    [1, true],
    [99, true],
    [100, false],
  ])("a share of %s is valid: %s", (sharePercent, valid) => {
    expect(isShareValid({ ownership: "joint", sharePercent })).toBe(valid);
  });

  it.each(Object.entries(entryOwnershipFieldStates))(
    "%s holds at 200%% text",
    async (_n, props) => {
      await expectHoldsAtDoubleText(<EntryOwnershipField {...props} />);
    },
  );
});

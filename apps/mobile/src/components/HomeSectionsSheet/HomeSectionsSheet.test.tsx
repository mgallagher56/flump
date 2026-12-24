import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { HomeSectionsSheet } from "./HomeSectionsSheet";
import type { HomeSectionsSheetProps } from "./HomeSectionsSheet";
import { homeSectionsSheetStates } from "./HomeSectionsSheet.states";

const draw = (props: Partial<HomeSectionsSheetProps> = {}) =>
  render(
    <ThemeProvider scheme="light">
      <HomeSectionsSheet {...homeSectionsSheetStates.chosen} {...props} />
    </ThemeProvider>,
  );
const press = (name: string) => act(async () => fireEvent.press(screen.getByLabelText(name)));

describe("HomeSectionsSheet", () => {
  const say = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
  beforeEach(() => say.mockReset());

  it("says which ticked sections show on Home now and which wait for figures", async () => {
    await draw();
    expect(screen.getByText("What you have in savings and investments. Showing.")).toBeTruthy();
    expect(screen.getByText("Your pension pots and what is paid in. Not showing.")).toBeTruthy();
    expect(screen.getByText("What you spend each month")).toBeTruthy();
  });

  it("the first cannot move up nor the last down", async () => {
    await draw();
    expect(screen.getByLabelText("Move Cards and loans up")).toBeDisabled();
    expect(screen.getByLabelText("Move Budget down")).toBeDisabled();
    expect(screen.getByLabelText("Move Savings up")).toBeEnabled();
  });

  it("a saved move says where the section went; one that did not save says nothing", async () => {
    const onMove = jest.fn(() => Promise.resolve(true));
    await draw({ onMove });
    await press("Move Savings up");
    expect(onMove).toHaveBeenCalledWith("savings", -1);
    expect(say).toHaveBeenLastCalledWith("Savings moved to position 1 of 4.");
    say.mockReset();
    await draw({ onMove: () => Promise.resolve(false) });
    await press("Move Savings up");
    expect(say).not.toHaveBeenCalled();
  });

  it("Reset to default order is off while the order is the default", async () => {
    await draw({ orderIsDefault: true });
    expect(screen.getByRole("button", { name: "Reset to default order" })).toBeDisabled();
    await draw();
    await act(async () => fireEvent.press(screen.getByTestId("home-sections-reset")));
    expect(say).toHaveBeenCalledWith("Sections are back in the default order.");
  });

  it.each(Object.entries(homeSectionsSheetStates))(
    "%s holds at 200%% text",
    async (_name, props) => {
      await expectHoldsAtDoubleText(<HomeSectionsSheet {...props} />);
    },
  );
});

import { act, render, screen, userEvent } from "@testing-library/react-native";
import { AccessibilityInfo, Alert } from "react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { DiscardImport } from "./DiscardImport";
import type { DiscardImportProps } from "./DiscardImport";
import { discardImportStates } from "./DiscardImport.states";

const draw = (props: DiscardImportProps) =>
  render(
    <ThemeProvider scheme="light">
      <DiscardImport {...props} />
    </ThemeProvider>,
  );

const answer = async (alert: jest.SpyInstance, text: string) => {
  const buttons: Array<{ text: string; onPress?: () => void }> = alert.mock.calls.at(-1)?.[2];
  await act(async () => {
    buttons.find((b) => b.text === text)?.onPress?.();
  });
};

describe("DiscardImport", () => {
  it("asks first, and discards only when confirmed", async () => {
    const user = userEvent.setup();
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    const onDiscard = jest.fn(async () => {});
    await draw({ onDiscard });
    await user.press(screen.getByRole("button", { name: "Discard" }));
    expect(alert.mock.calls.at(-1)?.[0]).toBe("Discard this import?");
    await answer(alert, "Keep it");
    expect(onDiscard).not.toHaveBeenCalled();
    await user.press(screen.getByRole("button", { name: "Discard" }));
    await answer(alert, "Discard import");
    expect(onDiscard).toHaveBeenCalledTimes(1);
  });

  it.each([
    [undefined, "You discarded this import"],
    ["Stocks ISA", "You discarded this import: Stocks ISA"],
  ])("tells a screen reader once it is discarded, named %s", async (name, said) => {
    const user = userEvent.setup();
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    const say = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
    say.mockClear();
    await draw({ onDiscard: async () => {}, name });
    await user.press(screen.getByRole("button", { name: /^Discard/ }));
    expect(say).not.toHaveBeenCalled();
    await answer(alert, "Discard import");
    expect(say.mock.calls).toEqual([[said]]);
  });

  it("says when it was not discarded, and can be tried again", async () => {
    const user = userEvent.setup();
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    const say = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
    say.mockClear();
    await draw({ onDiscard: () => Promise.reject(new Error("offline")) });
    await user.press(screen.getByRole("button", { name: "Discard" }));
    await answer(alert, "Discard import");
    expect(screen.getByTestId("import-discard-error")).toBeOnTheScreen();
    expect(say).not.toHaveBeenCalledWith("You discarded this import");
    expect(screen.getByRole("button", { name: "Discard" })).toBeEnabled();
  });

  it("names the import it discards in a list, and is off while one saves", async () => {
    await draw(discardImportStates.inList);
    expect(
      screen.getByRole("button", { name: "Discard Easy access saver, October 2026" }),
    ).toBeOnTheScreen();
    await screen.unmount();
    await draw(discardImportStates.saving);
    expect(screen.getByRole("button", { name: "Discard" })).toBeDisabled();
  });

  it.each(Object.entries(discardImportStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<DiscardImport {...props} />);
  });
});

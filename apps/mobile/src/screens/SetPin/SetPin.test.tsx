import { APP_PIN } from "@flump/copy/appLock";
import { fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import { SIGN_OUT } from "../../copy/auth";
import { readNewScreen } from "../../device/focusScreenReader";
import { useScreenReaderOn } from "../../device/useScreenReaderOn";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { SetPin } from "./SetPin";

jest.mock("../../device/focusScreenReader", () => ({ readNewScreen: jest.fn() }));

it("says what the PIN is for, and Sign out is the only way past it", async () => {
  const onSignOut = jest.fn();
  await render(
    <ThemeProvider scheme="light">
      <SetPin onChosen={async () => true} onSignOut={onSignOut} />
    </ThemeProvider>,
  );
  expect(screen.getByRole("header")).toHaveTextContent(APP_PIN.heading);
  expect(screen.getByText(APP_PIN.body)).toBeOnTheScreen();
  expect(APP_PIN.body).not.toMatch(/encrypt|protect|secure|account/i);
  expect(screen.getAllByRole("button")).toHaveLength(1);
  await waitFor(() =>
    expect(readNewScreen).toHaveBeenCalledWith(
      expect.objectContaining({ props: expect.objectContaining({ children: APP_PIN.heading }) }),
    ),
  );
  await fireEvent.press(screen.getByRole("button", { name: SIGN_OUT }));
  expect(onSignOut).toHaveBeenCalledTimes(1);
});

const readerIs = async (on: boolean) => {
  jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(on);
  const { result } = await renderHook(() => useScreenReaderOn());
  await waitFor(() => expect(result.current).toBe(on));
};

it.each([
  ["opens the keyboard at once", false],
  ["leaves the field alone with a screen reader on, so the heading and the reason are heard", true],
])("%s", async (_name, readerOn) => {
  await readerIs(readerOn);
  await render(
    <ThemeProvider scheme="light">
      <SetPin onChosen={async () => true} onSignOut={() => {}} />
    </ThemeProvider>,
  );
  expect(screen.getByTestId("new-pin")).toHaveProp("autoFocus", !readerOn);
  await readerIs(false);
});

it("holds at 200% text", async () => {
  await expectHoldsAtDoubleText(<SetPin onChosen={async () => true} onSignOut={() => {}} />);
});

import { APP_LOCK, BIOMETRICS_OFFER } from "@flump/copy/appLock";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { readNewScreen } from "../../device/focusScreenReader";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { OfferBiometrics } from "./OfferBiometrics";

jest.mock("../../device/focusScreenReader", () => ({ readNewScreen: jest.fn() }));

async function show(onAnswer = jest.fn(async (_use: boolean) => true)) {
  await render(
    <ThemeProvider scheme="light">
      <OfferBiometrics kind="fingerprint" onAnswer={onAnswer} />
    </ThemeProvider>,
  );
  return onAnswer;
}

const press = (name: string) =>
  act(async () => {
    await fireEvent.press(screen.getByRole("button", { name }));
  });

describe("OfferBiometrics", () => {
  it("names what the phone has, and takes yes or not now", async () => {
    const onAnswer = await show();
    expect(screen.getByRole("header")).toHaveTextContent("Use your fingerprint to open Flump?");
    await press(APP_LOCK.openWithBiometrics("fingerprint"));
    expect(onAnswer).toHaveBeenLastCalledWith(true);
    await press(BIOMETRICS_OFFER.notNow);
    expect(onAnswer).toHaveBeenLastCalledWith(false);
  });

  it("says so when the phone said no, and can be tried again", async () => {
    await show(jest.fn(async (_use: boolean) => false));
    await press(APP_LOCK.openWithBiometrics("fingerprint"));
    expect(screen.getByText(APP_LOCK.biometricsFailed)).toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: APP_LOCK.openWithBiometrics("fingerprint") }),
    ).toBeEnabled();
  });

  it("has its heading read as a new screen", async () => {
    await show();
    await waitFor(() =>
      expect(readNewScreen).toHaveBeenCalledWith(
        expect.objectContaining({
          props: expect.objectContaining({ children: BIOMETRICS_OFFER.heading("fingerprint") }),
        }),
      ),
    );
  });

  it("holds at 200% text", async () => {
    await expectHoldsAtDoubleText(
      <OfferBiometrics kind="fingerprintOrFace" onAnswer={async () => true} />,
    );
  });
});

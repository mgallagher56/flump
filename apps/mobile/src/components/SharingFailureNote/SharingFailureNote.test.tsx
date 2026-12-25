import { REAUTH } from "@flump/copy/accountData";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import type { ReauthResult } from "../../auth/session";
import { focusScreenReader } from "../../device/focusScreenReader";
import { ShowInPage } from "../../navigation/showInPage";
import { fakeApp, renderWithSession } from "../../testing/fakeAppSession";
import { SharingFailureNote } from "./SharingFailureNote";
import { sharingFailureNoteStates as states } from "./SharingFailureNote.states";

jest.mock("../../device/focusScreenReader", () => ({ focusScreenReader: jest.fn() }));

const SIGN_IN_FIRST = "For your security, sign in again, then try again.";
const words = () => screen.getByTestId("sharing-error");
const button = () => screen.queryByRole("button", { name: "Sign in again" });

async function pressed(result: ReauthResult) {
  const app = fakeApp();
  app.session.reauthenticate.mockResolvedValueOnce(result);
  await renderWithSession(<SharingFailureNote {...states.signInAgain} />, app);
  expect(words()).toHaveTextContent(SIGN_IN_FIRST);
  await fireEvent.press(screen.getByRole("button", { name: "Sign in again" }));
  await waitFor(() => expect(app.session.reauthenticate).toHaveBeenCalledTimes(1));
}

describe("SharingFailureNote", () => {
  it.each([
    ["failed", "We could not change this. Nothing has changed. Try again."],
    ["unconfirmed", "We could not check whether this changed. Try again."],
  ] as const)("%s: says so, with nothing about signing in", async (state, message) => {
    await renderWithSession(<SharingFailureNote {...states[state]} />, fakeApp());
    expect(words()).toHaveTextContent(message);
    expect(button()).toBeNull();
  });

  it("is brought into view with its button, then again once the person has signed in", async () => {
    const showInPage = jest.fn();
    const app = fakeApp();
    app.session.reauthenticate.mockResolvedValueOnce("confirmed");
    await renderWithSession(
      <ShowInPage.Provider value={showInPage}>
        <SharingFailureNote {...states.signInAgain} />
      </ShowInPage.Provider>,
      app,
    );
    expect(showInPage).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByRole("button", { name: "Sign in again" }));
    await waitFor(() => expect(button()).toBeNull());
    expect(showInPage).toHaveBeenCalledTimes(2);
  });

  it("signed in again: the screen reader moves to the note, which is not read out twice", async () => {
    jest.mocked(focusScreenReader).mockClear();
    const spoken = jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockReturnValue();
    await pressed("confirmed");
    await waitFor(() => expect(button()).toBeNull());
    expect(focusScreenReader).toHaveBeenCalledTimes(1);
    expect(focusScreenReader).toHaveBeenCalledWith(expect.anything());
    expect(spoken).not.toHaveBeenCalledWith(expect.stringContaining("You signed in again"));
    jest.restoreAllMocks();
  });

  it("signed in again: asks them to make the choice again, and shares nothing itself", async () => {
    await pressed("confirmed");
    await waitFor(() =>
      expect(words()).toHaveTextContent(
        "You signed in again. Make your choice again to share this.",
      ),
    );
    expect(button()).toBeNull();
  });

  it.each([
    ["differentAccount", REAUTH.differentAccount],
    ["failed", REAUTH.failed],
    ["unavailable", REAUTH.unavailable],
    ["cancelled", SIGN_IN_FIRST],
  ] as const)("%s: keeps the button", async (result, message) => {
    await pressed(result);
    await waitFor(() => expect(words()).toHaveTextContent(message));
    expect(button()).not.toBeNull();
  });
});

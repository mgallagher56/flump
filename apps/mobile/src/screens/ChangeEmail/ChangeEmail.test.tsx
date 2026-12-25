import { REAUTH } from "@flump/copy/accountData";
import { EMAIL_CHANGE as COPY, emailChangeError } from "@flump/copy/emailChange";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { SessionProvider } from "../../auth/SessionProvider";
import { ApiProvider } from "../../data/ApiProvider";
import { SessionData, sessionCache, testQueryClient } from "../../data/fakeApi";
import { queryKeys } from "../../data/queryKeys";
import { focusScreenReader } from "../../device/focusScreenReader";
import { fakeApp, renderWithSession } from "../../testing/fakeAppSession";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { ChangeEmail } from "./ChangeEmail";

jest.mock("../../device/focusScreenReader", () => ({ focusScreenReader: jest.fn() }));

const NEW = "new@example.com";

async function open(app = fakeApp(), offline = false, queryClient = testQueryClient()) {
  const onDone = jest.fn();
  queryClient.setQueryData(queryKeys.userEmail(), "old@example.com");
  await renderWithSession(
    <ApiProvider client={null} queryClient={queryClient}>
      <ChangeEmail offline={offline} onDone={onDone} />
    </ApiProvider>,
    app,
  );
  return { ...app, onDone, queryClient };
}

const type = (testID: string, text: string) =>
  act(async () => fireEvent.changeText(screen.getByTestId(testID), text));
const press = (name: string) =>
  act(async () => fireEvent.press(screen.getByRole("button", { name })));
const toCodeStep = async () => {
  await type("change-email-address", ` ${NEW} `);
  await press(COPY.send);
};

describe("ChangeEmail", () => {
  it("asks for a full address before it sends anything", async () => {
    const { accountData } = await open();
    await type("change-email-address", "new@");
    expect(screen.queryByText(COPY.newEmailInvalid)).toBeNull();
    await press(COPY.send);
    expect(screen.getByText(COPY.newEmailInvalid)).toBeOnTheScreen();
    expect(accountData.startEmailChange).not.toHaveBeenCalled();
  });

  it("changes the email with the code, and Profile then shows the new address", async () => {
    const { accountData, onDone, queryClient } = await open();
    await toCodeStep();
    expect(accountData.startEmailChange).toHaveBeenCalledWith(NEW);
    expect(screen.getByText(`We sent a code to ${NEW}.`)).toBeOnTheScreen();
    expect(queryClient.getQueryData(queryKeys.userEmail())).toBe("old@example.com");

    await press(COPY.confirm);
    expect(screen.getByText(COPY.codeMissing)).toBeOnTheScreen();
    expect(accountData.confirmEmailChange).not.toHaveBeenCalled();
    await type("change-email-code", " 123456 ");
    await press(COPY.confirm);
    expect(accountData.confirmEmailChange).toHaveBeenCalledWith("123456");
    expect(queryClient.getQueryData(queryKeys.userEmail())).toBe(NEW);
    expect(
      screen.getByText(`Your email has changed. You now sign in with ${NEW}.`),
    ).toBeOnTheScreen();
    await press("Back to Profile");
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("offers a fresh sign-in, which sends nothing itself", async () => {
    const app = fakeApp();
    app.accountData.startEmailChange.mockResolvedValueOnce({ ok: false, problem: "recentLogin" });
    await open(app);
    await toCodeStep();
    expect(screen.getByText(emailChangeError("start", "recentLogin"))).toBeOnTheScreen();
    await press("Sign in again");
    expect(app.session.reauthenticate).toHaveBeenCalledTimes(1);
    expect(app.accountData.startEmailChange).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/You signed in again/)).toBeOnTheScreen();
    await press(COPY.send);
    expect(screen.getByTestId("change-email-code")).toBeOnTheScreen();
  });

  it("says so when somebody else signs in", async () => {
    const app = fakeApp();
    app.accountData.startEmailChange.mockResolvedValueOnce({ ok: false, problem: "recentLogin" });
    app.session.reauthenticate.mockResolvedValueOnce("differentAccount");
    await open(app);
    await toCodeStep();
    await press("Sign in again");
    expect(screen.getByText(REAUTH.differentAccount)).toBeOnTheScreen();
  });

  it("keeps the code step after a wrong code, and can go back for another address", async () => {
    const app = fakeApp();
    app.accountData.confirmEmailChange.mockResolvedValueOnce({ ok: false, problem: "codeRefused" });
    await open(app);
    await toCodeStep();
    await type("change-email-code", "000000");
    await press(COPY.confirm);
    expect(screen.getByText(emailChangeError("confirm", "codeRefused"))).toBeOnTheScreen();
    await press(COPY.startAgain);
    expect(screen.queryByTestId("change-email-message")).toBeNull();
    expect(screen.getByTestId("change-email-address").props.value).toBe(` ${NEW} `);
  });

  it("reads the address again when the answer to the code is lost", async () => {
    const app = fakeApp();
    app.accountData.confirmEmailChange.mockRejectedValueOnce(new Error("offline"));
    const { queryClient } = await open(app);
    await toCodeStep();
    await type("change-email-code", "123456");
    await press(COPY.confirm);
    expect(screen.getByText(emailChangeError("confirm", "failed"))).toBeOnTheScreen();
    expect(queryClient.getQueryState(queryKeys.userEmail())?.isInvalidated).toBe(true);
  });

  it("sends nothing offline, and says why", async () => {
    const { accountData } = await open(fakeApp(), true);
    expect(screen.getByText(COPY.offline)).toBeOnTheScreen();
    await toCodeStep();
    expect(accountData.startEmailChange).not.toHaveBeenCalled();
  });

  it("comes back at the code step after the app lock took the page away, and not once it is done", async () => {
    const { queryClient } = await open();
    await toCodeStep();
    await screen.unmount();
    await open(fakeApp(), false, queryClient);
    expect(screen.getByText(`We sent a code to ${NEW}.`)).toBeOnTheScreen();
    await type("change-email-code", "123456");
    await press(COPY.confirm);
    await screen.unmount();
    await open(fakeApp(), false, queryClient);
    expect(screen.getByTestId("change-email-address").props.value).toBe("");
  });

  it("forgets the address after ten minutes away", async () => {
    jest.useFakeTimers();
    try {
      const { queryClient } = await open();
      await toCodeStep();
      await screen.unmount();
      await act(async () => jest.advanceTimersByTime(9 * 60_000));
      expect(queryClient.getQueryData(queryKeys.emailChangeSentTo())).toBe(NEW);
      await act(async () => jest.advanceTimersByTime(61_000));
      expect(queryClient.getQueryData(queryKeys.emailChangeSentTo())).toBeUndefined();
    } finally {
      jest.useRealTimers();
    }
  });

  it("forgets the address at sign-out", async () => {
    const seen = sessionCache();
    const app = fakeApp();
    const ui = (signedIn: boolean) => (
      <SessionData signedIn={signedIn} client={null} seen={seen}>
        {signedIn ? <ChangeEmail offline={false} onDone={jest.fn()} /> : null}
      </SessionData>
    );
    const view = await render(ui(true), {
      wrapper: ({ children }) => (
        <ThemeProvider scheme="light">
          <SessionProvider app={app.app}>{children}</SessionProvider>
        </ThemeProvider>
      ),
    });
    const signedInCache = seen.current;
    signedInCache.setQueryData(queryKeys.userEmail(), "old@example.com");
    await toCodeStep();
    expect(signedInCache.getQueryData(queryKeys.emailChangeSentTo())).toBe(NEW);
    await view.rerender(ui(false));
    expect(signedInCache.getQueryData(queryKeys.emailChangeSentTo())).toBeUndefined();
    expect(seen.current.getQueryData(queryKeys.emailChangeSentTo())).toBeUndefined();
  });

  it("takes a screen reader to each new step, and not to the first one shown", async () => {
    const led = jest.mocked(focusScreenReader);
    led.mockClear();
    await open();
    expect(led).not.toHaveBeenCalled();
    await toCodeStep();
    expect(led).toHaveBeenCalledTimes(1);
    await press(COPY.startAgain);
    expect(led).toHaveBeenCalledTimes(2);
    await press(COPY.send);
    await type("change-email-code", "123456");
    await press(COPY.confirm);
    expect(led).toHaveBeenCalledTimes(4);
  });

  it("sends one code however fast the button is pressed", async () => {
    const { accountData } = await open();
    await type("change-email-address", NEW);
    const button = screen.getByRole("button", { name: COPY.send });
    await act(async () => {
      void fireEvent.press(button);
      void fireEvent.press(button);
    });
    expect(accountData.startEmailChange).toHaveBeenCalledTimes(1);
  });

  it("holds at double text size", async () => {
    await expectHoldsAtDoubleText(
      <ApiProvider client={null} queryClient={testQueryClient()}>
        <ChangeEmail onDone={jest.fn()} />
      </ApiProvider>,
    );
  });
});

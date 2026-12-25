import { legalPage } from "@flump/business-details/legal-pages";
import { SIGN_IN_CODE } from "@flump/copy/signIn";
import { act, render, screen, userEvent } from "@testing-library/react-native";
import { AccessibilityInfo, Dimensions } from "react-native";
import type { SignInCodes } from "../../data/signInCodes";
import { focusScreenReader } from "../../device/focusScreenReader";
import { hostAbove } from "../../testing/hostTree";
import { viewStyle } from "../../testing/styles";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { SignInCode } from "./SignInCode";
import type { SignInCodeProps } from "./SignInCode";

jest.mock("react-native-webview", () => {
  const { View } = jest.requireActual("react-native");
  return { WebView: View };
});

jest.mock("../../device/focusScreenReader", () => ({ focusScreenReader: jest.fn() }));

const PAGE = "https://app.test.invalid/sign-in/check";
const button = (name: string) => screen.getByRole("button", { name });
function says(message: object) {
  const { props } = screen.getByTestId("human-check-page", { includeHiddenElements: true });
  const onMessage: (event: { nativeEvent: { url: string; data: string } }) => void =
    props.onMessage;
  return act(async () => onMessage({ nativeEvent: { url: PAGE, data: JSON.stringify(message) } }));
}

async function show(over: Partial<SignInCodeProps> = {}) {
  const codes = {
    sendCode: jest.fn<ReturnType<SignInCodes["sendCode"]>, [unknown]>(async () => ({
      ticket: "the-ticket",
    })),
    checkCode: jest.fn<ReturnType<SignInCodes["checkCode"]>, [unknown]>(async () => ({
      problem: "code_refused",
    })),
  };
  const props = {
    mode: { checkUrl: PAGE },
    marketingOrigin: "https://s.test.invalid",
    codes,
    notice: null,
    pending: false,
    onBack: jest.fn(),
    onOtherPage: jest.fn(),
    onProvider: jest.fn(),
    onSignedIn: jest.fn(),
    ...over,
  };
  await render(
    <ThemeProvider scheme="light">
      <SignInCode {...props} />
    </ThemeProvider>,
  );
  return { ...props, codes, user: userEvent.setup() };
}

/** To the second step, with the check answered before Continue is pressed. */
async function askForCode(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByTestId("sign-in-email-field"), "me@example.com");
  await says({ state: "answered", token: "human" });
  await user.press(button("Continue"));
  await screen.findByRole("header", { name: "Check your email" });
}

beforeEach(() => {
  jest.useFakeTimers();
});
afterEach(() => {
  jest.clearAllMocks();
  jest.useRealTimers();
});

it.each([
  ["an iPad", 1080, "center", "row"],
  ["a phone", 390, "flex-start", undefined],
] as const)(
  "on %s every button fills the card and the links line up",
  async (_on, width, side, row) => {
    const window = { width, height: 810, scale: 2, fontScale: 1 };
    const dimensions = jest.spyOn(Dimensions, "get").mockReturnValue(window);
    await show();
    for (const name of ["Continue", "Continue with Apple", "Back"]) {
      expect(viewStyle(button(name).props.style).maxWidth).toBeUndefined();
    }
    const link = screen.getByRole("link", { name: SIGN_IN_CODE.otherPage });
    expect(viewStyle(link.props.style).alignSelf).toBe(side);
    const legal = hostAbove(screen.getByRole("link", { name: legalPage("privacy").title }));
    expect(viewStyle(legal.props.style).flexDirection).toBe(row);
    dimensions.mockRestore();
  },
);

it("asks for a code, then signs in with its ticket", async () => {
  const { codes, onSignedIn, user } = await show();
  await askForCode(user);
  expect(codes.sendCode).toHaveBeenCalledWith({ email: "me@example.com", humanCheck: "human" });
  const signedIn = { ok: true as const, tokens: { accessToken: "a", refreshToken: "r" } };
  await user.type(screen.getByTestId("sign-in-code-field"), "123456");
  await user.press(button("Sign in"));
  expect(await screen.findByText(/That code did not work/)).toBeOnTheScreen();
  codes.checkCode.mockResolvedValue(signedIn);
  await user.press(button("Sign in"));
  expect(codes.checkCode).toHaveBeenLastCalledWith({ ticket: "the-ticket", code: "123456" });
  expect(onSignedIn).toHaveBeenCalledWith(signedIn);
});

it("waits for the human check when Continue is pressed first, then sends by itself", async () => {
  const { codes, user } = await show();
  await user.type(screen.getByTestId("sign-in-email-field"), "me@example.com");
  await user.press(button("Continue"));
  expect(codes.sendCode).not.toHaveBeenCalled();
  await says({ state: "answered", token: "human" });
  expect(codes.sendCode).toHaveBeenCalledTimes(1);
});

it("leaves every other way in open while only the check is awaited", async () => {
  const { codes, onBack, onProvider, user } = await show();
  await user.press(button("Continue"));
  await user.press(button("Continue with Apple"));
  expect(onProvider).toHaveBeenCalledWith("apple");
  await says({ state: "answered", token: "late" });
  expect(codes.sendCode).not.toHaveBeenCalled();
  await user.press(button("Back"));
  expect(onBack).toHaveBeenCalledTimes(1);
});

it("moves a screen reader to each step's heading, and reads out what went wrong", async () => {
  const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
  const { user } = await show();
  expect(focusScreenReader).not.toHaveBeenCalled();
  await askForCode(user);
  expect(focusScreenReader).toHaveBeenCalledTimes(1);
  await user.press(button("Sign in"));
  await screen.findByText(/That code did not work/);
  expect(announce).toHaveBeenLastCalledWith(expect.stringMatching(/That code did not work/));
});

it("says a code makes an account for someone new, and shows the legal pages", async () => {
  await show();
  expect(screen.getByRole("link", { name: "Privacy notice" })).toBeOnTheScreen();
  expect(screen.getByText(/creates your account/)).toBeOnTheScreen();
});

it("says so when the human check cannot finish, and asks the server nothing", async () => {
  const { codes, user } = await show();
  await user.press(button("Continue"));
  await says({ state: "failed" });
  expect(await screen.findByText(/could not check that you are a person/)).toBeOnTheScreen();
  expect(codes.sendCode).not.toHaveBeenCalled();
});

it("needs a new check for every code, to the same address", async () => {
  const { codes, user } = await show();
  await askForCode(user);
  await user.press(button("Send a new code"));
  expect(codes.sendCode).toHaveBeenCalledTimes(1);
  await says({ state: "answered", token: "again" });
  expect(codes.sendCode).toHaveBeenLastCalledWith({ email: "me@example.com", humanCheck: "again" });
  expect(await screen.findByText(/newest email/)).toBeOnTheScreen();
});

it("goes back for another address", async () => {
  const { user } = await show();
  await askForCode(user);
  await user.press(button("Use a different email"));
  expect(screen.getByRole("header", { name: "Sign in to Flump" })).toBeOnTheScreen();
});

it("says why the browser's way in did not finish", async () => {
  await show({ notice: "failed" });
  expect(screen.getByText("Sign-in did not finish. Try again.")).toBeOnTheScreen();
});

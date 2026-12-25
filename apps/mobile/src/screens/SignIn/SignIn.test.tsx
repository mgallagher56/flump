import { legalPage } from "@flump/business-details/legal-pages";
import { render, screen, userEvent, within } from "@testing-library/react-native";
import { Dimensions, Linking, StyleSheet } from "react-native";
import { hostAbove } from "../../testing/hostTree";
import { textStyle, viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { SignIn } from "./SignIn";
import type { SignInProps } from "./SignIn";

jest.mock("expo-router", () => {
  return { Link: ({ children }: { children: unknown }) => children };
});

const base = (): SignInProps => ({
  notice: null,
  pending: false,
  onSignIn: jest.fn(),
  onCreateAccount: jest.fn(),
  onOpenCalculators: jest.fn(),
  marketingOrigin: "https://site.test.invalid",
});

async function show(props: Partial<SignInProps> = {}, scheme: "light" | "dark" = "light") {
  const all = { ...base(), ...props };
  await render(
    <ThemeProvider scheme={scheme}>
      <SignIn {...all} />
    </ThemeProvider>,
  );
  return all;
}

describe("SignIn", () => {
  it.each([
    ["an iPad", 1080, "center", "row"],
    ["a phone", 390, undefined, undefined],
  ] as const)(
    "on %s every button fills the card, and the words line up with them",
    async (_device, width, aligned, legalDirection) => {
      const window = { width, height: 810, scale: 2, fontScale: 1 };
      const dimensions = jest.spyOn(Dimensions, "get").mockReturnValue(window);
      await show({ onLookAround: jest.fn(), onOpenSharedGroup: jest.fn() });
      const card = within(screen.getByTestId("sign-in-card"));
      const buttons = card.getAllByRole("button");
      expect(buttons).toHaveLength(5);
      for (const button of buttons) {
        expect(viewStyle(button.props.style).maxWidth).toBeUndefined();
      }
      const name = card.getByRole("header", { name: "Flump" });
      expect(textStyle(name.props.style).textAlign).toBe(aligned);
      expect(textStyle(card.getByText("Finance without the fog").props.style).textAlign).toBe(
        aligned,
      );
      expect(
        viewStyle(card.getByTestId("sign-in-logo", { includeHiddenElements: true }).props.style)
          .alignSelf,
      ).toBe(aligned);
      const legal = hostAbove(screen.getByRole("link", { name: legalPage("privacy").title }));
      expect(viewStyle(legal.props.style).flexDirection).toBe(legalDirection);
      expect(viewStyle(legal.props.style).justifyContent).toBe(aligned);
      dimensions.mockRestore();
    },
  );

  it("the card and the legal links are one column up to 560, centred, never stretched left", async () => {
    await show();
    const card = screen.getByTestId("sign-in-card");
    const legal = screen.getByRole("link", { name: legalPage("privacy").title });
    const stack = StyleSheet.flatten(hostAbove(card).props.style);
    // A stretched child held to its maxWidth starts at the left edge: on an iPad's 720 column the
    // card sat 160 left of centre. Centred by the stack, it fills a phone's width as before.
    expect(stack.alignItems).toBe("center");
    for (const column of [card, hostAbove(legal)]) {
      const style = StyleSheet.flatten(column.props.style);
      expect(style.maxWidth).toBe(560);
      expect(style.width).toBe("100%");
      expect(style.alignSelf).toBeUndefined();
    }
  });

  it("shows the name, the tagline, Sign in and Create account", async () => {
    await show();
    expect(screen.getByRole("header", { name: "Flump" })).toBeOnTheScreen();
    expect(screen.getByText("Finance without the fog")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Sign in" })).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Create account" })).toBeOnTheScreen();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("leads back to a group they were sent, only while the phone holds its link", async () => {
    await show();
    expect(screen.queryByTestId("sign-in-shared-group")).toBeNull();
    const onOpenSharedGroup = jest.fn();
    await show({ onOpenSharedGroup });
    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: "Open the group you were sent" }));
    expect(onOpenSharedGroup).toHaveBeenCalledTimes(1);
  });

  it("the name and both ways in sit on one card; the legal links under it", async () => {
    await show();
    const card = within(screen.getByTestId("sign-in-card"));
    expect(card.getByText("Finance without the fog")).toBeOnTheScreen();
    expect(card.getByRole("button", { name: "Sign in" })).toBeOnTheScreen();
    expect(card.getByRole("button", { name: "Create account" })).toBeOnTheScreen();
    expect(card.queryAllByRole("link")).toHaveLength(0);
    expect(screen.getAllByRole("link").length).toBeGreaterThanOrEqual(2);
  });

  it("Sign in and Create account call their actions", async () => {
    const props = await show({}, "dark");
    const user = userEvent.setup();
    await user.press(screen.getByRole("button", { name: "Sign in" }));
    await user.press(screen.getByRole("button", { name: "Create account" }));
    expect(props.onSignIn).toHaveBeenCalledTimes(1);
    expect(props.onCreateAccount).toHaveBeenCalledTimes(1);
  });

  it("links the privacy notice and terms on the marketing site", async () => {
    const open = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    await show();
    const user = userEvent.setup();
    await user.press(screen.getByRole("link", { name: "Privacy notice" }));
    await user.press(screen.getByRole("link", { name: "Terms of use" }));
    expect(open.mock.calls).toEqual([
      ["https://site.test.invalid/privacy?app=1"],
      ["https://site.test.invalid/terms?app=1"],
    ]);
  });

  it("while signing in, Sign in is busy and Create account and Use calculators are disabled", async () => {
    await show({ pending: true });
    expect(screen.getByRole("button", { name: "Sign in" })).toBeBusy();
    expect(screen.getByRole("button", { name: "Create account" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Use calculators" })).toBeDisabled();
  });

  it("shows a third quieter action to open the calculators without an account", async () => {
    const props = await show();
    const card = within(screen.getByTestId("sign-in-card"));
    const button = card.getByRole("button", { name: "Use calculators" });
    expect(button).toBeOnTheScreen();
    expect(button.props.accessibilityHint).toBe(
      "No account needed. Nothing you type is saved or sent.",
    );
    expect(
      card.getByText("No account needed. Nothing you type is saved or sent."),
    ).toBeOnTheScreen();
    await userEvent.setup().press(button);
    expect(props.onOpenCalculators).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["denied", "Sign-in was refused. Check you are using the right account, then try again."],
    ["failed", "Sign-in did not finish. Try again."],
    ["unavailable", "We could not reach Flump. Check your connection and try again."],
  ] as const)("a %s sign-in says what happened and what to do", async (notice, words) => {
    await show({ notice });
    expect(screen.getByRole("alert")).toHaveTextContent(words);
  });

  it("holds at 200% text with a message showing", async () => {
    await expectHoldsAtDoubleText(<SignIn {...base()} notice="failed" />);
  });
});

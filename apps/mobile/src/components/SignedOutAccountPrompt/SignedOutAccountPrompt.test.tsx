import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { SignedOutAccountPrompt } from "./SignedOutAccountPrompt";
import { signedOutAccountPromptStates } from "./SignedOutAccountPrompt.states";

describe("SignedOutAccountPrompt", () => {
  it.each(["light", "dark"] as const)(
    "in %s mode shows the note and calls onGoToSignIn when pressed",
    async (scheme) => {
      jest.useRealTimers();
      const onGoToSignIn = jest.fn();
      await render(
        <ThemeProvider scheme={scheme}>
          <SignedOutAccountPrompt onGoToSignIn={onGoToSignIn} />
        </ThemeProvider>,
      );
      expect(
        screen.getByText("Sign in or create an account to save your own figures."),
      ).toBeOnTheScreen();
      await userEvent.setup().press(screen.getByRole("button", { name: "Go to sign in" }));
      expect(onGoToSignIn).toHaveBeenCalledTimes(1);
    },
  );

  it("as a row, is one button named by its words", async () => {
    jest.useRealTimers();
    const onGoToSignIn = jest.fn();
    await render(
      <ThemeProvider scheme="light">
        <SignedOutAccountPrompt layout="row" onGoToSignIn={onGoToSignIn} />
      </ThemeProvider>,
    );
    await userEvent
      .setup()
      .press(
        screen.getByRole("button", { name: "Save your own figures. Sign in or create an account" }),
      );
    expect(onGoToSignIn).toHaveBeenCalledTimes(1);
  });

  it.each(Object.entries(signedOutAccountPromptStates))(
    "%s holds at 200%% text",
    async (_name, props) => {
      await expectHoldsAtDoubleText(<SignedOutAccountPrompt {...props} />);
    },
  );
});

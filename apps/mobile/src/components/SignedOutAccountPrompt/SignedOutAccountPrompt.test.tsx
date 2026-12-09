import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { SignedOutAccountPrompt } from "./SignedOutAccountPrompt";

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

  it("holds at 200% text", async () => {
    await expectHoldsAtDoubleText(<SignedOutAccountPrompt onGoToSignIn={jest.fn()} />);
  });
});

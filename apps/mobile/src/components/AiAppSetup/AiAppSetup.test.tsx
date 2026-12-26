import { render, screen, userEvent } from "@testing-library/react-native";
import { textStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { AiAppSetup } from "./AiAppSetup";
import type { AiAppSetupProps } from "./AiAppSetup";
import { aiAppSetupStates } from "./AiAppSetup.states";

const ADDRESS = "https://api.example.test/mcp";

async function draw(props: AiAppSetupProps, textScale?: number) {
  const onCopy = jest.fn();
  const onOpenLink = jest.fn();
  await render(
    <ThemeProvider scheme="light" textScale={textScale}>
      <AiAppSetup {...props} onCopy={onCopy} onOpenLink={onOpenLink} />
    </ThemeProvider>,
  );
  return { onCopy, onOpenLink, user: userEvent.setup() };
}

describe("AiAppSetup", () => {
  beforeEach(() => jest.useRealTimers());

  it("starts on Claude, with its steps, what goes in each box and approving last", async () => {
    const { onCopy, onOpenLink, user } = await draw(aiAppSetupStates.claude);
    expect(
      screen.getByRole("button", { name: "Step 2: Add Flump to your AI app", expanded: true }),
    ).toBeOnTheScreen();
    expect(
      screen.getByText("Choose Add, then Add custom connector. Fill in the boxes as below."),
    ).toBeOnTheScreen();
    expect(screen.getByText("5.")).toBeOnTheScreen();
    expect(
      screen.getByText(
        "Flump asks you to approve the app, either as you sign in or here in step 3. It reads nothing until you do.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText("Leave these empty.")).toBeOnTheScreen();

    expect(screen.getByTestId("mcp-server-url")).toHaveTextContent(ADDRESS);
    await user.press(screen.getByRole("button", { name: "Copy the address" }));
    expect(onCopy.mock.calls).toEqual([[ADDRESS, "Address copied"]]);

    await user.press(screen.getByRole("link", { name: "Claude's help page" }));
    await user.press(screen.getByRole("link", { name: "Connect AI on the Flump website" }));
    expect(onOpenLink.mock.calls).toEqual([
      [
        "https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp",
      ],
      ["https://example.test/features/ai-connection#setup"],
    ]);
  });

  it("changes to another app's steps when it is picked, and copies its command", async () => {
    const { onCopy, user } = await draw(aiAppSetupStates.claude);
    await user.press(screen.getByTestId("ai-app"));
    await user.press(screen.getByTestId("ai-app-option-claudeCode"));
    expect(screen.getByText("Run this in your terminal.")).toBeOnTheScreen();
    expect(screen.queryByTestId("ai-app-form")).toBeNull();
    await user.press(screen.getByRole("button", { name: "Copy this text" }));
    expect(onCopy.mock.calls).toEqual([
      [`claude mcp add --scope user --transport http flump ${ADDRESS}`, "Copied"],
    ]);
  });

  it("says Gemini is not available in the UK yet", async () => {
    await draw(aiAppSetupStates.geminiNotInTheUk);
    expect(screen.getByTestId("ai-app-availability")).toHaveTextContent(
      /^Not available in the UK yet\./,
    );
  });

  it("keeps the help for problems and the facts closed until pressed", async () => {
    const { user } = await draw(aiAppSetupStates.claude);
    const fact = "Flump has no feature to make payments.";
    expect(screen.queryByText(fact)).toBeNull();
    await user.press(screen.getByTestId("ai-connection-facts-toggle"));
    expect(screen.getByText(fact)).toBeOnTheScreen();
    expect(screen.queryByText(/^You want to use a different Flump account/)).toBeNull();
    await user.press(screen.getByTestId("ai-app-problems-toggle"));
    expect(screen.getByText(/^You want to use a different Flump account/)).toBeOnTheScreen();
  });

  it.each(Object.entries(aiAppSetupStates))("holds at 200%% text: %s", async (_name, props) => {
    await expectHoldsAtDoubleText(<AiAppSetup {...props} />);
  });

  it("puts the address on its own full-width line so it wraps", async () => {
    await draw(aiAppSetupStates.claude, 2);
    const address = screen.getByTestId("mcp-server-url");
    expect(address.props.numberOfLines).toBeUndefined();
    expect(textStyle(address.props.style)).toMatchObject({ alignSelf: "stretch" });
  });
});

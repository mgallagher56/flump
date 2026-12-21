import { render, screen, userEvent } from "@testing-library/react-native";
import { textStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { McpSetupSteps } from "./McpSetupSteps";
import { mcpSetupStepsStates } from "./McpSetupSteps.states";

describe("McpSetupSteps", () => {
  beforeEach(() => jest.useRealTimers());

  it("starts closed, opens on press and shows the steps, server URL copy and guide link", async () => {
    const onCopyServerUrl = jest.fn();
    const onOpenGuide = jest.fn();
    await render(
      <ThemeProvider scheme="light">
        <McpSetupSteps
          {...mcpSetupStepsStates.closed}
          onCopyServerUrl={onCopyServerUrl}
          onOpenGuide={onOpenGuide}
        />
      </ThemeProvider>,
    );

    const toggle = screen.getByTestId("how-to-connect-toggle");
    expect(toggle.props.accessibilityState).toMatchObject({ expanded: false });
    expect(screen.queryByTestId("set-up-panel")).toBeNull();

    const user = userEvent.setup();
    await user.press(toggle);

    expect(screen.getByTestId("set-up-panel")).toBeOnTheScreen();
    // Sign-in first (Claude or ChatGPT), then a token for other AI apps.
    expect(
      screen.getByText(
        "Claude or ChatGPT: add Flump as a connector at the address below and sign in.",
      ),
    ).toBeOnTheScreen();
    expect(
      screen.getByText("Other AI apps: create a token above and copy it. It is shown only once."),
    ).toBeOnTheScreen();
    expect(screen.getByTestId("mcp-server-url")).toHaveTextContent("https://api.example.test/mcp");

    await user.press(screen.getByRole("button", { name: "Copy the server address" }));
    expect(onCopyServerUrl).toHaveBeenCalledTimes(1);

    await user.press(screen.getByRole("link", { name: "AI connections on the Flump website" }));
    expect(onOpenGuide).toHaveBeenCalledTimes(1);
  });

  it.each(Object.entries(mcpSetupStepsStates))("holds at 200%% text: %s", async (_name, props) => {
    await expectHoldsAtDoubleText(<McpSetupSteps {...props} />);
  });

  it("puts the server address on its own full-width line so it wraps, with Copy beneath", async () => {
    await render(
      <ThemeProvider scheme="light" textScale={2}>
        <McpSetupSteps {...mcpSetupStepsStates.open} onCopyServerUrl={() => {}} />
      </ThemeProvider>,
    );
    const address = screen.getByTestId("mcp-server-url");
    expect(address.props.numberOfLines).toBeUndefined();
    expect(textStyle(address.props.style)).toMatchObject({ alignSelf: "stretch" });
    expect(textStyle(address.props.style).fontFamily).toBeUndefined();
    expect(textStyle(address.parent?.props.style).flexDirection).toBeUndefined();
  });
});

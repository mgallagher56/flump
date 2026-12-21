import { render, screen, userEvent } from "@testing-library/react-native";
import { textStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { McpTokenList } from "./McpTokenList";
import { mcpTokenListStates } from "./McpTokenList.states";

describe("McpTokenList", () => {
  beforeEach(() => jest.useRealTimers());

  it("renders nothing when the token list is empty", async () => {
    await render(
      <ThemeProvider scheme="light">
        <McpTokenList {...mcpTokenListStates.empty} />
      </ThemeProvider>,
    );
    expect(screen.queryByTestId("active-tokens-table")).toBeNull();
  });

  it("lists active, disconnected and expired tokens with en-GB counts and Disconnect only on active", async () => {
    const onDisconnect = jest.fn();
    await render(
      <ThemeProvider scheme="light">
        <McpTokenList {...mcpTokenListStates.mixed} onDisconnect={onDisconnect} />
      </ThemeProvider>,
    );

    expect(screen.getByText("Claude Desktop")).toBeOnTheScreen();
    expect(screen.getByText("Active")).toBeOnTheScreen();
    expect(screen.getByText("Can propose changes")).toBeOnTheScreen();
    expect(screen.getByText("Last used 9 Nov 2026")).toBeOnTheScreen();
    expect(screen.getByText("1,234 requests")).toBeOnTheScreen();

    expect(screen.getByText("Disconnected")).toBeOnTheScreen();
    expect(screen.getByText("1 request")).toBeOnTheScreen();
    expect(screen.getByText("Expired")).toBeOnTheScreen();
    expect(screen.queryByText("Names shown")).toBeNull();
    expect(screen.queryByText("Names hidden")).toBeNull();

    expect(screen.queryByTestId("revoke-token-00000000-0000-4000-8000-000000000719")).toBeNull();
    expect(screen.queryByTestId("revoke-token-00000000-0000-4000-8000-000000000720")).toBeNull();

    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: "Disconnect Claude Desktop" }));
    expect(onDisconnect).toHaveBeenCalledWith(mcpTokenListStates.mixed.tokens[0]);
  });

  it("is a list for screen readers, named Connection tokens", async () => {
    await render(
      <ThemeProvider scheme="light">
        <McpTokenList {...mcpTokenListStates.mixed} />
      </ThemeProvider>,
    );
    // A label on a plain View is read by nothing: the list role makes it a named group.
    const list = screen.getByTestId("active-tokens-table");
    expect(list.props.accessibilityRole).toBe("list");
    expect(list.props.accessibilityLabel).toBe("Connection tokens");
  });

  // The empty state renders nothing, so there is no text to scale.
  it.each(Object.entries(mcpTokenListStates).filter(([, props]) => props.tokens.length > 0))(
    "holds at 200%% text: %s",
    async (_name, props) => {
      await expectHoldsAtDoubleText(<McpTokenList {...props} />);
    },
  );

  it("lets the long token prefix wrap instead of running past the row", async () => {
    await render(
      <ThemeProvider scheme="light" textScale={2}>
        <McpTokenList {...mcpTokenListStates.mixed} />
      </ThemeProvider>,
    );
    const [prefix] = screen.getAllByText(mcpTokenListStates.mixed.tokens[0]?.tokenPrefix ?? "");
    expect(prefix?.props.numberOfLines).toBeUndefined();
    expect(textStyle(prefix?.props.style)).toMatchObject({ alignSelf: "stretch" });
    expect(textStyle(prefix?.props.style).fontFamily).toBeUndefined();
  });
});

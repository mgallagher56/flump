import { render, screen, userEvent } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import { textStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { McpTokenBanner } from "./McpTokenBanner";
import { mcpTokenBannerStates } from "./McpTokenBanner.states";

describe("McpTokenBanner", () => {
  beforeEach(() => jest.useRealTimers());
  afterEach(() => jest.restoreAllMocks());

  it("announces its title once when it appears, for iOS and Android screen readers", async () => {
    const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
    const view = await render(
      <ThemeProvider scheme="light">
        <McpTokenBanner {...mcpTokenBannerStates.created} />
      </ThemeProvider>,
    );
    expect(announce).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenCalledWith("Token created");

    await view.rerender(
      <ThemeProvider scheme="light">
        <McpTokenBanner {...mcpTokenBannerStates.copied} />
      </ThemeProvider>,
    );
    expect(announce).toHaveBeenCalledTimes(1);
  });

  it("shows the one-time token and warning and invokes Copy on press", async () => {
    const onCopy = jest.fn();
    await render(
      <ThemeProvider scheme="light">
        <McpTokenBanner {...mcpTokenBannerStates.created} onCopy={onCopy} />
      </ThemeProvider>,
    );

    expect(screen.getByRole("header", { name: "Token created" })).toBeOnTheScreen();
    expect(screen.getByText("Copy it now. It will not be shown again.")).toBeOnTheScreen();
    expect(screen.getByTestId("new-token-banner-value")).toHaveTextContent(
      mcpTokenBannerStates.created.token,
    );

    await userEvent.setup().press(screen.getByRole("button", { name: "Copy" }));
    expect(onCopy).toHaveBeenCalledTimes(1);
  });

  it("shows Copied when copied is true", async () => {
    await render(
      <ThemeProvider scheme="dark">
        <McpTokenBanner {...mcpTokenBannerStates.copied} />
      </ThemeProvider>,
    );

    expect(screen.getByRole("button", { name: "Copied" })).toBeOnTheScreen();
  });

  it.each(Object.entries(mcpTokenBannerStates))("holds at 200%% text: %s", async (_name, props) => {
    await expectHoldsAtDoubleText(<McpTokenBanner {...props} />);
  });

  it("lets the long unbroken token wrap across the banner instead of running past it", async () => {
    await render(
      <ThemeProvider scheme="light" textScale={2}>
        <McpTokenBanner {...mcpTokenBannerStates.created} />
      </ThemeProvider>,
    );
    const value = screen.getByTestId("new-token-banner-value");
    expect(value.props.numberOfLines).toBeUndefined();
    expect(textStyle(value.props.style)).toMatchObject({ alignSelf: "stretch" });
    expect(textStyle(value.props.style).fontFamily).toBeUndefined();
    expect(textStyle(value.props.style).fontVariant).toContain("tabular-nums");
  });
});

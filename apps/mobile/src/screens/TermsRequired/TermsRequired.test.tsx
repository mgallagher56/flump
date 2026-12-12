import { render, screen, userEvent, within } from "@testing-library/react-native";
import { Linking } from "react-native";
import { fakeApp, renderWithSession } from "../../testing/fakeAppSession";
import { viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { TermsRequired } from "./TermsRequired";

const ORIGIN = "https://m.test.invalid";

describe("TermsRequired", () => {
  it("sends the person to the website, checks again, and offers Sign out", async () => {
    const open = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    const onRetry = jest.fn();
    const onSignOut = jest.fn();
    await render(
      <ThemeProvider scheme="light">
        <TermsRequired marketingOrigin={ORIGIN} onRetry={onRetry} onSignOut={onSignOut} />
      </ThemeProvider>,
    );
    expect(
      screen.getByRole("header", {
        name: "Please check our terms and privacy notice on the website",
      }),
    ).toBeOnTheScreen();
    expect(screen.queryByRole("alert")).toBeNull();
    const user = userEvent.setup();
    await user.press(screen.getByRole("link", { name: "Open the Flump website" }));
    expect(open).toHaveBeenCalledWith(ORIGIN);
    await user.press(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    await user.press(screen.getByRole("button", { name: "Sign out" }));
    expect(onSignOut).toHaveBeenCalledTimes(1);
    open.mockRestore();
  });

  it("without onSignOut, offers no Sign out", async () => {
    await render(
      <ThemeProvider scheme="light">
        <TermsRequired marketingOrigin={ORIGIN} onRetry={() => {}} />
      </ThemeProvider>,
    );
    expect(screen.queryByRole("button", { name: "Sign out" })).toBeNull();
  });

  it("a decorative welcome panel above the card, hidden from screen readers and without words (A6)", async () => {
    await render(
      <ThemeProvider scheme="light">
        <TermsRequired marketingOrigin={ORIGIN} onRetry={() => {}} />
      </ThemeProvider>,
    );
    const panel = screen.getByTestId("terms-welcome-panel", { includeHiddenElements: true });
    expect(panel.props.accessibilityElementsHidden).toBe(true);
    expect(panel.props.importantForAccessibility).toBe("no-hide-descendants");
    // The picture alone: no heading or words of the panel's own.
    expect(
      within(panel).getByTestId("terms-welcome-picture", { includeHiddenElements: true }),
    ).toBeTruthy();
    expect(within(panel).queryAllByRole("header", { includeHiddenElements: true })).toHaveLength(0);
    // The card heads with its words alone: no logo under the panel.
    expect(JSON.stringify(screen.toJSON())).not.toContain("RNSVGRadialGradient");
  });

  it("the welcome panel is the card's column, centred: never stretched left of a tablet's centre", async () => {
    await render(
      <ThemeProvider scheme="light">
        <TermsRequired marketingOrigin={ORIGIN} onRetry={() => {}} />
      </ThemeProvider>,
    );
    const panel = screen.getByTestId("terms-welcome-panel", { includeHiddenElements: true });
    const style = viewStyle(panel.props.style);
    // Stretched and held to 560, it started at the left edge of a 720 column, off the card.
    expect(style.maxWidth).toBe(560);
    expect(style.width).toBe("100%");
    expect(style.alignSelf).toBeUndefined();
  });

  it("the data rights sit under the card as quiet rows, with Sign out, not in it (A6)", async () => {
    await renderWithSession(
      <TermsRequired
        marketingOrigin={ORIGIN}
        onRetry={() => {}}
        onSignOut={() => {}}
        onDeleteAccount={() => {}}
      />,
      fakeApp(),
    );
    const card = within(screen.getByTestId("status-card"));
    expect(card.getByRole("button", { name: "Try again" })).toBeOnTheScreen();
    expect(card.queryByTestId("account-data-actions")).toBeNull();
    expect(card.queryByRole("button", { name: "Sign out" })).toBeNull();
    expect(screen.getByTestId("account-data-actions")).toBeOnTheScreen();
    // Quiet: no divider over the delete row.
    expect(
      viewStyle(screen.getByTestId("account-data-delete").props.style).borderTopWidth,
    ).toBeUndefined();
    expect(screen.getByRole("button", { name: "Sign out" })).toBeOnTheScreen();
  });

  it("holds at 200% text", async () => {
    await expectHoldsAtDoubleText(
      <TermsRequired marketingOrigin={ORIGIN} onRetry={() => {}} onSignOut={() => {}} />,
    );
  });
});

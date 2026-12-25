import { render, screen, userEvent } from "@testing-library/react-native";
import { Dimensions } from "react-native";
import { viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { EmptyState } from "./EmptyState";
import { emptyStateStates } from "./EmptyState.states";

describe("EmptyState", () => {
  it("names what is not here as a heading, says what fills it, and offers each way on", async () => {
    const start = jest.fn();
    const website = jest.fn();
    await render(
      <ThemeProvider scheme="light">
        <EmptyState
          {...emptyStateStates.twoActions}
          actions={[
            { label: "Start monthly check-in", onPress: start },
            { label: "Open the Flump website", onPress: website, variant: "link" },
          ]}
        />
      </ThemeProvider>,
    );
    expect(screen.getByRole("header", { name: "No monthly balances yet" })).toBeOnTheScreen();
    expect(screen.getByText(/Record this month's balances/)).toBeOnTheScreen();
    const user = userEvent.setup();
    await user.press(screen.getByRole("button", { name: "Start monthly check-in" }));
    await user.press(screen.getByRole("link", { name: "Open the Flump website" }));
    expect([start.mock.calls.length, website.mock.calls.length]).toEqual([1, 1]);
  });

  it("shows no button when it has no action", async () => {
    await render(
      <ThemeProvider scheme="light">
        <EmptyState {...emptyStateStates.noAction} />
      </ThemeProvider>,
    );
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("puts a picture above the heading, hidden from screen readers, and none without one", async () => {
    await render(
      <ThemeProvider scheme="light">
        <EmptyState {...emptyStateStates.withPicture} testID="empty" />
      </ThemeProvider>,
    );
    const slot = screen.getByTestId("empty-illustration", { includeHiddenElements: true });
    expect(slot.props.accessibilityElementsHidden).toBe(true);
    expect(slot.props.importantForAccessibility).toBe("no-hide-descendants");
    const root = screen.getByTestId("empty");
    expect(root.children[0]).toBe(slot);
    await render(
      <ThemeProvider scheme="light">
        <EmptyState {...emptyStateStates.noAction} testID="empty" />
      </ThemeProvider>,
    );
    expect(screen.queryByTestId("empty-illustration", { includeHiddenElements: true })).toBeNull();
  });

  it.each(Object.entries(emptyStateStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<EmptyState {...props} />);
  });

  it("runs no wider than the page's one column, from the start, so a wide page reads the same", async () => {
    await render(
      <ThemeProvider scheme="light">
        <EmptyState {...emptyStateStates.noAction} testID="empty" />
      </ThemeProvider>,
    );
    expect(viewStyle(screen.getByTestId("empty").props.style)).toMatchObject({
      alignSelf: "stretch",
      maxWidth: 720,
    });
  });

  it("with a picture on a tablet, is one centred column as wide as its button", async () => {
    const window = { width: 1024, height: 768, scale: 2, fontScale: 1 };
    const dimensions = jest.spyOn(Dimensions, "get").mockReturnValue(window);
    await render(
      <ThemeProvider scheme="light">
        <EmptyState {...emptyStateStates.withPicture} testID="empty" />
      </ThemeProvider>,
    );
    expect(viewStyle(screen.getByTestId("empty").props.style)).toMatchObject({
      alignSelf: "center",
      width: "100%",
      maxWidth: 360,
    });
    dimensions.mockRestore();
  });
});

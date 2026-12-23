import { render, screen, userEvent } from "@testing-library/react-native";
import { viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { expectWholeWords } from "../../testing/wholeWords";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { CollapsibleDrawer } from "./CollapsibleDrawer";
import { collapsibleDrawerStates } from "./CollapsibleDrawer.states";

const insetOf = (id: string) => viewStyle(screen.getByTestId(id).props.style).paddingHorizontal;

describe("CollapsibleDrawer", () => {
  it("starts closed, opens and closes, and says which", async () => {
    await render(
      <ThemeProvider scheme="light">
        <CollapsibleDrawer {...collapsibleDrawerStates.closed} />
      </ThemeProvider>,
    );
    const user = userEvent.setup();
    const closed = screen.getByRole("button", { name: "Show changes by account" });
    expect(closed.props.accessibilityState).toMatchObject({ expanded: false });
    expect(screen.queryByText(/Each account's change/)).toBeNull();
    await user.press(closed);
    const open = screen.getByRole("button", { name: "Hide changes by account" });
    expect(open.props.accessibilityState).toMatchObject({ expanded: true });
    expect(screen.getByText(/Each account's change/)).toBeOnTheScreen();
    await user.press(open);
    expect(screen.queryByText(/Each account's change/)).toBeNull();
  });

  it("keeps the words of its toggle whole at the iPhone's largest text", async () => {
    // Device check (23 Dec 2026): "Assumption / s, pots and year by year".
    await render(
      <ThemeProvider scheme="light" textScale={3.12}>
        <CollapsibleDrawer {...collapsibleDrawerStates.closed} />
      </ThemeProvider>,
    );
    await expectWholeWords(() => screen.getByText("Show changes by account"), 2 / 3.12);
  });

  it("follows a caller that holds its state, and asks it to change", async () => {
    const onOpenChange = jest.fn();
    const drawer = (open: boolean) => (
      <ThemeProvider scheme="light">
        <CollapsibleDrawer
          {...collapsibleDrawerStates.closed}
          open={open}
          onOpenChange={onOpenChange}
        />
      </ThemeProvider>
    );
    const view = await render(drawer(false));
    await userEvent.setup().press(screen.getByRole("button", { name: "Show changes by account" }));
    expect(onOpenChange).toHaveBeenLastCalledWith(true);
    // Still closed: the caller has not opened it.
    expect(screen.queryByText(/Each account's change/)).toBeNull();
    await view.rerender(drawer(true));
    expect(screen.getByText(/Each account's change/)).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByRole("button", { name: "Hide changes by account" }));
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
  });

  it("lines its control up with a card's rows when inset, and never insets the rows twice", async () => {
    await render(
      <ThemeProvider scheme="light">
        <CollapsibleDrawer {...collapsibleDrawerStates.inset} initiallyOpen testID="d" />
        <CollapsibleDrawer {...collapsibleDrawerStates.closed} testID="plain" />
      </ThemeProvider>,
    );
    // spacing.4, as ListRow and AccountRow.
    expect(insetOf("d-toggle")).toBe(16);
    expect(insetOf("d")).toBeUndefined();
    expect(insetOf("plain-toggle")).toBeUndefined();
  });

  it.each(Object.entries(collapsibleDrawerStates))(
    "%s holds at 200%% text",
    async (_name, props) => {
      await expectHoldsAtDoubleText(<CollapsibleDrawer {...props} />);
    },
  );
});

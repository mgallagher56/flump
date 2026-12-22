import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { CollapsibleDrawer } from "./CollapsibleDrawer";
import { collapsibleDrawerStates } from "./CollapsibleDrawer.states";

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

  it.each(Object.entries(collapsibleDrawerStates))(
    "%s holds at 200%% text",
    async (_name, props) => {
      await expectHoldsAtDoubleText(<CollapsibleDrawer {...props} />);
    },
  );
});

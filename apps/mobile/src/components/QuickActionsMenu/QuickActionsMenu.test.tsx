import { render, screen, userEvent, within } from "@testing-library/react-native";
import { QUICK_ACTIONS_MENU } from "../../copy/navigation";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { QuickActionsMenu } from "./QuickActionsMenu";
import type { QuickActionsMenuProps } from "./QuickActionsMenu";
import { quickActionsMenuStates } from "./QuickActionsMenu.states";

function renderMenu(props: QuickActionsMenuProps) {
  const handlers = {
    onPageAction: jest.fn(),
    onQuickAction: jest.fn(),
    onChoose: jest.fn(),
    onClose: jest.fn(),
  };
  const ui = (
    <ThemeProvider scheme="light">
      <QuickActionsMenu {...props} {...handlers} />
    </ThemeProvider>
  );
  return { handlers, ui };
}

describe("QuickActionsMenu", () => {
  it("shows the page's own actions under On this page, then the person's picks, then Choose quick actions", async () => {
    await render(renderMenu(quickActionsMenuStates.withPageActions).ui);
    const onPage = within(screen.getByTestId("quick-actions-on-page"));
    expect(onPage.getByRole("header", { name: "On this page" })).toBeOnTheScreen();
    expect(onPage.getByRole("button", { name: "Add account" })).toBeOnTheScreen();
    const yours = within(screen.getByTestId("quick-actions-yours"));
    expect(yours.getByRole("header", { name: "Your quick actions" })).toBeOnTheScreen();
    // The contract's labels, in the order given (the ids below hold the order).
    expect(yours.getByText("Add a budget expense")).toBeOnTheScreen();
    expect(yours.getByText("Start monthly check-in")).toBeOnTheScreen();
    const ids = screen
      .getAllByRole(/button|link/)
      .map((b) => String(b.props.testID))
      .filter((id) => id.startsWith("quick-actions-"));
    expect(ids).toEqual([
      "quick-actions-close",
      "quick-actions-page-add-account",
      "quick-actions-item-addExpense",
      "quick-actions-item-checkIn",
      "quick-actions-choose",
    ]);
    expect(screen.getByRole("link", { name: "Choose quick actions" })).toBeOnTheScreen();
  });

  it("leaves out On this page when the page has no action, and Your quick actions when none are picked", async () => {
    await render(renderMenu(quickActionsMenuStates.quickActionsOnly).ui);
    expect(screen.queryByTestId("quick-actions-on-page")).toBeNull();
    expect(screen.getByTestId("quick-actions-yours")).toBeOnTheScreen();
    await render(renderMenu(quickActionsMenuStates.chooseOnly).ui);
    expect(screen.queryByTestId("quick-actions-on-page")).toBeNull();
    expect(screen.queryByTestId("quick-actions-yours")).toBeNull();
    expect(screen.getByTestId("quick-actions-choose")).toBeOnTheScreen();
  });

  it("says which item was pressed", async () => {
    const { handlers, ui } = renderMenu(quickActionsMenuStates.fourPicks);
    await render(ui);
    const user = userEvent.setup();
    await user.press(screen.getByTestId("quick-actions-page-add-common"));
    expect(handlers.onPageAction).toHaveBeenCalledWith("add-common");
    await user.press(screen.getByTestId("quick-actions-item-addPensionPot"));
    expect(handlers.onQuickAction).toHaveBeenCalledWith("addPensionPot");
    await user.press(screen.getByTestId("quick-actions-choose"));
    expect(handlers.onChoose).toHaveBeenCalledTimes(1);
    await user.press(screen.getByRole("button", { name: QUICK_ACTIONS_MENU.close }));
    expect(handlers.onClose).toHaveBeenCalledTimes(1);
    expect(handlers.onQuickAction).toHaveBeenCalledTimes(1);
  });

  it.each(Object.entries(quickActionsMenuStates))(
    "%s holds at 200%% text",
    async (_name, props) => {
      await expectHoldsAtDoubleText(<QuickActionsMenu {...props} />);
    },
  );
});

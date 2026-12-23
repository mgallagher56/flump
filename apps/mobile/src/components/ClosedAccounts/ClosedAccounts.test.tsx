import { render, screen, userEvent, within } from "@testing-library/react-native";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { ClosedAccounts } from "./ClosedAccounts";
import type { ClosedAccountsProps } from "./ClosedAccounts";
import { closedAccountsStates } from "./ClosedAccounts.states";

const draw = (props: ClosedAccountsProps) =>
  render(
    <ThemeProvider scheme="light">
      <ClosedAccounts {...props} />
    </ThemeProvider>,
  );

describe("ClosedAccounts", () => {
  it("starts shut to how many there are; open, each row says when it closed and no figure", async () => {
    const onOpenAccount = jest.fn();
    await draw({ ...closedAccountsStates.two, onOpenAccount });
    expect(
      screen.getByTestId("accounts-closed-summary", { includeHiddenElements: true }),
    ).toHaveTextContent("2 accounts");
    expect(screen.queryByTestId("closed-account-row-saver")).toBeNull();
    const user = userEvent.setup();
    await user.press(screen.getByRole("button", { name: "Closed accounts" }));
    const row = screen.getByRole("link", { name: "Holiday saver, Closed on 22 Dec 2026" });
    expect(within(row).queryByText(/£/)).toBeNull();
    expect(screen.getByRole("link", { name: "Old card, Closed on 3 Jun 2026" })).toBeOnTheScreen();
    await user.press(row);
    expect(onOpenAccount.mock.calls).toEqual([["saver"]]);
  });

  it("draws nothing with none closed", async () => {
    await draw(closedAccountsStates.none);
    expect(screen.queryByTestId("accounts-closed")).toBeNull();
  });
});

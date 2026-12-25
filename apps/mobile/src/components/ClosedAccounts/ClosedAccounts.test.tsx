import { ACCOUNT_FORM } from "@flump/copy/accountForms";
import { act, render, screen, userEvent, within } from "@testing-library/react-native";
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

/** Draws it and opens the section. */
const open = async (props: ClosedAccountsProps) => {
  await draw(props);
  const user = userEvent.setup();
  await user.press(screen.getByRole("button", { name: "Closed accounts" }));
  return user;
};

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

  it("Reopen names its account, sends it once while it waits, and does not open its page", async () => {
    const onOpenAccount = jest.fn();
    let answer: ((result: { status: "saved" }) => void) | undefined;
    const onReopen = jest.fn(
      () =>
        new Promise<{ status: "saved" }>((resolve) => {
          answer = resolve;
        }),
    );
    const user = await open({ ...closedAccountsStates.two, onOpenAccount, onReopen });
    await user.press(screen.getByRole("button", { name: "Reopen Holiday saver" }));
    expect(screen.getByTestId("closed-account-reopen-saver")).toBeBusy();
    await user.press(screen.getByRole("button", { name: "Reopen Old card" }));
    expect(onReopen.mock.calls).toEqual([[closedAccountsStates.two.accounts[0]]]);
    expect(onOpenAccount).not.toHaveBeenCalled();
    await act(async () => answer?.({ status: "saved" }));
    expect(screen.getByTestId("closed-account-reopen-saver")).not.toBeBusy();
    expect(screen.queryByTestId("accounts-closed-error")).toBeNull();
  });

  it("a refusal says why, and it can be tried again", async () => {
    const onReopen = jest.fn().mockResolvedValue({ status: "conflict" });
    const user = await open({ ...closedAccountsStates.two, onReopen });
    await user.press(screen.getByRole("button", { name: "Reopen Holiday saver" }));
    expect(screen.getByTestId("accounts-closed-error")).toHaveTextContent(ACCOUNT_FORM.conflict);
    await user.press(screen.getByRole("button", { name: "Reopen Holiday saver" }));
    expect(onReopen).toHaveBeenCalledTimes(2);
  });

  it("with no connection the rows open and none can be reopened", async () => {
    await open(closedAccountsStates.offline);
    expect(screen.getByRole("link", { name: /^Holiday saver/ })).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: /^Reopen/ })).toBeNull();
  });

  it("one with a change still waiting on this phone says so and cannot be reopened yet", async () => {
    await open({ ...closedAccountsStates.two, waiting: new Set(["saver"]) });
    expect(
      screen.getByRole("link", { name: "Holiday saver, Closed on 22 Dec 2026, Not sent yet" }),
    ).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Reopen Holiday saver" })).toBeNull();
    expect(screen.getByRole("button", { name: "Reopen Old card" })).toBeOnTheScreen();
  });

  it("draws nothing with none closed", async () => {
    await draw(closedAccountsStates.none);
    expect(screen.queryByTestId("accounts-closed")).toBeNull();
  });
});

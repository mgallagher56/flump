import { act, render, screen, userEvent } from "@testing-library/react-native";
import { Alert } from "react-native";
import type { AccountWriteResult } from "../../data/accountWrites";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { CloseAccount } from "./CloseAccount";
import type { CloseAccountProps } from "./CloseAccount";
import { closeAccountStates } from "./CloseAccount.states";

const draw = (props: CloseAccountProps) =>
  render(
    <ThemeProvider scheme="light">
      <CloseAccount {...props} />
    </ThemeProvider>,
  );

const write = (result: AccountWriteResult = { status: "saved" }) =>
  jest.fn<Promise<AccountWriteResult>, [boolean]>(async () => result);

async function answerAlert(alert: jest.SpyInstance, label: string) {
  const buttons: Array<{ text?: string; onPress?: () => void }> =
    alert.mock.calls.at(-1)?.[2] ?? [];
  await act(async () => buttons.find((b: { text?: string }) => b.text === label)?.onPress?.());
}

describe("CloseAccount", () => {
  let alert: jest.SpyInstance;
  beforeEach(() => {
    alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
  });
  afterEach(() => jest.restoreAllMocks());

  it("asks first, saying what goes to £0 and what stays, then closes once", async () => {
    const onSetClosed = write();
    await draw({ ...closeAccountStates.open, onSetClosed });
    await userEvent.setup().press(screen.getByRole("button", { name: "Close account" }));
    expect(onSetClosed).not.toHaveBeenCalled();
    expect(alert).toHaveBeenCalledTimes(1);
    expect(alert.mock.calls[0]?.[0]).toBe("Close Holiday saver?");
    expect(alert.mock.calls[0]?.[1]).toBe(
      "Its balance and monthly amount go to £0 today. Any budget line linked to it goes to £0 and is unlinked. Its past months stay in your net worth history. You can reopen it later, starting from £0.",
    );
    // Not the red of a delete: it can be reopened.
    expect(alert.mock.calls[0]?.[2]).toContainEqual(
      expect.objectContaining({ text: "Close account", style: "default" }),
    );
    await answerAlert(alert, "Close account");
    expect(onSetClosed.mock.calls).toEqual([[true]]);
  });

  it("says that sharing with the household ends, for an account that is shared", async () => {
    await draw({ ...closeAccountStates.shared, onSetClosed: write() });
    await userEvent.setup().press(screen.getByRole("button", { name: "Close account" }));
    expect(alert.mock.calls[0]?.[1]).toMatch(
      /starting from £0\. It also stops being shared with your household, and stays private if you reopen it\.$/,
    );
  });

  it("Cancel closes nothing", async () => {
    const onSetClosed = write();
    await draw({ ...closeAccountStates.open, onSetClosed });
    await userEvent.setup().press(screen.getByRole("button", { name: "Close account" }));
    await answerAlert(alert, "Cancel");
    expect(onSetClosed).not.toHaveBeenCalled();
  });

  it("a closed account says when, and reopens without asking", async () => {
    const onSetClosed = write();
    await draw({ ...closeAccountStates.closed, onSetClosed });
    expect(screen.getByTestId("account-close-line")).toHaveTextContent(
      "Closed on 22 Dec 2026. Its past months stay in your net worth history. To delete it, reopen it first.",
    );
    await userEvent.setup().press(screen.getByRole("button", { name: "Reopen account" }));
    expect(alert).not.toHaveBeenCalled();
    expect(onSetClosed.mock.calls).toEqual([[false]]);
  });

  it.each([
    [{ status: "conflict" }, /changed somewhere else/],
    [{ status: "failed", kind: "unavailable" }, /./],
  ] as const)("%j says so and leaves the button", async (result, words) => {
    await draw({ ...closeAccountStates.closed, onSetClosed: write(result) });
    await userEvent.setup().press(screen.getByRole("button", { name: "Reopen account" }));
    expect(screen.getByTestId("account-close-error")).toHaveTextContent(words);
    expect(screen.getByRole("button", { name: "Reopen account" })).toBeOnTheScreen();
  });

  it("with no connection an open account shows nothing, a closed one only its line", async () => {
    await draw({ ...closeAccountStates.open, offered: false });
    expect(screen.queryByTestId("account-close")).toBeNull();
    await draw(closeAccountStates.closedOffline);
    expect(screen.getByTestId("account-close-line")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Reopen account" })).toBeNull();
  });
});

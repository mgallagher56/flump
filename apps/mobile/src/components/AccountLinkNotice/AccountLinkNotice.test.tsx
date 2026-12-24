import { act, render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { AccountLinkNotice } from "./AccountLinkNotice";
import type { AccountLinkNoticeProps } from "./AccountLinkNotice";
import { accountLinkNoticeStates } from "./AccountLinkNotice.states";

const draw = (props: AccountLinkNoticeProps) =>
  render(
    <ThemeProvider scheme="light">
      <AccountLinkNotice {...props} />
    </ThemeProvider>,
  );

describe("AccountLinkNotice", () => {
  it("names the entry and the account, and links once however often it is pressed", async () => {
    let finish: (() => void) | undefined;
    const onLink = jest.fn(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    await draw({ ...accountLinkNoticeStates.saving, onLink });
    expect(screen.getByText("Monthly saving")).toBeOnTheScreen();
    const user = userEvent.setup();
    await user.press(screen.getByTestId("account-link-saving-link"));
    await user.press(screen.getByTestId("account-link-saving-link"));
    expect(onLink).toHaveBeenCalledTimes(1);
    await act(async () => finish?.());
    await user.press(screen.getByRole("button", { name: "Link to Easy access savings" }));
    expect(onLink).toHaveBeenCalledTimes(2);
  });

  it("Keep my own figure saves nothing", async () => {
    const onKeep = jest.fn();
    const onLink = jest.fn(async () => undefined);
    await draw({ ...accountLinkNoticeStates.debt, onKeep, onLink });
    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: "Keep my own figure, Car loan payment" }));
    expect(onKeep).toHaveBeenCalledTimes(1);
    expect(onLink).not.toHaveBeenCalled();
  });

  it.each(Object.entries(accountLinkNoticeStates))("%s holds at 200%% text", async (_n, props) => {
    await expectHoldsAtDoubleText(<AccountLinkNotice {...props} />);
  });
});

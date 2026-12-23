import { ACCOUNT_DELETED_CLOSE, WEB_ACCOUNT_DELETED } from "@flump/copy/accountData";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { AccountDeleted } from "./AccountDeleted";

describe("AccountDeleted", () => {
  it("says the account is gone in web's words, leads nowhere else and closes to sign-in", async () => {
    const onClose = jest.fn();
    await render(
      <ThemeProvider scheme="light">
        <AccountDeleted onClose={onClose} />
      </ThemeProvider>,
    );
    expect(screen.getByRole("header")).toHaveTextContent(WEB_ACCOUNT_DELETED.heading);
    expect(screen.getByText(WEB_ACCOUNT_DELETED.body)).toBeOnTheScreen();
    expect(screen.getByText(WEB_ACCOUNT_DELETED.thanks)).toBeOnTheScreen();
    // The home page leads to prices, which the stores do not allow a link to reach.
    expect(screen.queryByRole("link")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: ACCOUNT_DELETED_CLOSE }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("holds at 200% text", async () => {
    await expectHoldsAtDoubleText(<AccountDeleted onClose={() => {}} />);
  });
});

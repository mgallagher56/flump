import { WEB_DELETE } from "@flump/copy/accountData";
import { render, screen, userEvent, within } from "@testing-library/react-native";
import { fakeApp, renderWithSession } from "../../testing/fakeAppSession";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { NotInvited } from "./NotInvited";

describe("NotInvited", () => {
  it("says the account is not invited, as web does, and offers Sign out", async () => {
    const onSignOut = jest.fn();
    await render(
      <ThemeProvider scheme="light">
        <NotInvited onSignOut={onSignOut} />
      </ThemeProvider>,
    );
    expect(
      screen.getByRole("header", { name: "This account has not been invited yet" }),
    ).toBeOnTheScreen();
    expect(screen.queryByRole("alert")).toBeNull();
    await userEvent.setup().press(screen.getByRole("button", { name: "Sign out" }));
    expect(onSignOut).toHaveBeenCalledTimes(1);
  });

  it("Sign out stays in the card; the data rights sit under it as quiet rows (A6)", async () => {
    const onDeleteAccount = jest.fn();
    await renderWithSession(
      <NotInvited onSignOut={() => {}} onDeleteAccount={onDeleteAccount} />,
      fakeApp(),
    );
    const card = within(screen.getByTestId("status-card"));
    expect(card.getByRole("button", { name: "Sign out" })).toBeOnTheScreen();
    expect(card.queryByTestId("account-data-actions")).toBeNull();
    await userEvent.setup().press(screen.getByRole("button", { name: WEB_DELETE.trigger }));
    expect(onDeleteAccount).toHaveBeenCalledTimes(1);
  });

  it("holds at 200% text", async () => {
    await expectHoldsAtDoubleText(<NotInvited onSignOut={() => {}} />);
  });
});

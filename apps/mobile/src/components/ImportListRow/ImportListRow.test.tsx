import { dark, light } from "@flump/tokens/native";
import { render, screen, userEvent } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { ImportListRow } from "./ImportListRow";
import type { ImportListRowProps } from "./ImportListRow";
import { importListRowStates } from "./ImportListRow.states";

const draw = (props: ImportListRowProps, scheme: "light" | "dark" = "light") =>
  render(
    <ThemeProvider scheme={scheme}>
      <ImportListRow {...props} />
    </ThemeProvider>,
  );

describe("ImportListRow", () => {
  it("is one link, at least 48 high, named by the date, what it is about, status, outcome and expiry", async () => {
    await draw(importListRowStates.readyToReview);
    const row = screen.getByRole("link", {
      name: "Review import received 20 Dec 2026. Easy access saver, December 2026. Ready to review. 12 monthly balances to review. This import expires in 3 days.",
    });
    expect(StyleSheet.flatten(row.props.style)).toMatchObject({ minHeight: 48 });
  });

  it("shows the accounts and months it is about", async () => {
    await draw(importListRowStates.readyToReview);
    expect(screen.getByText("Easy access saver, December 2026")).toBeOnTheScreen();
  });

  it("an import that is not open is viewed, not reviewed", async () => {
    await draw(importListRowStates.saved);
    expect(
      screen.getByRole("link", {
        name: "View import received 10 Dec 2026. Easy access saver, November 2026. Saved. 9 saved.",
      }),
    ).toBeOnTheScreen();
  });

  it("shows the date, the pill, the outcome and the expiry line", async () => {
    await draw(importListRowStates.changesToReview);
    expect(screen.getByText("Received 18 Dec 2026")).toBeOnTheScreen();
    expect(screen.getByText("Ready to review")).toBeOnTheScreen();
    expect(screen.getByText("5 changes to review")).toBeOnTheScreen();
    expect(screen.getByText("These changes expire today.")).toBeOnTheScreen();
  });

  it("leaves out the expiry line for an import that is no longer waiting", async () => {
    await draw(importListRowStates.expired);
    expect(screen.queryByText(/expire/)).toBeNull();
    expect(screen.getByText("Cleared without saving")).toBeOnTheScreen();
  });

  it("offers to discard one still waiting, named by what it is about, apart from the link", async () => {
    await draw(importListRowStates.readyToReview);
    expect(
      screen.getByRole("button", { name: "Discard Easy access saver, December 2026" }),
    ).toBeOnTheScreen();
    await screen.unmount();
    await draw(importListRowStates.discarded);
    expect(screen.getByTestId("import-row-status")).toHaveTextContent("Discarded");
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("calls onOpen when pressed", async () => {
    const user = userEvent.setup();
    const onOpen = jest.fn();
    await draw({ ...importListRowStates.undone, onOpen });
    await user.press(screen.getByRole("link"));
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["light", light],
    ["dark", dark],
  ] as const)("the saved pill uses web's positive tone in %s", async (scheme, tokens) => {
    await draw(importListRowStates.saved, scheme);
    expect(viewStyle(screen.getByTestId("import-row-status").props.style).backgroundColor).toBe(
      tokens.colors["status.positive.bg"],
    );
  });

  it.each(Object.entries(importListRowStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<ImportListRow {...props} />);
  });
});

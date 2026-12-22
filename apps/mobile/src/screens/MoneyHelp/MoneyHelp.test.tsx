import { MONEY_HELP } from "@flump/copy/moneyHelp";
import { render, screen, userEvent, within } from "@testing-library/react-native";
import { Linking } from "react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { MoneyHelp } from "./MoneyHelp";

// No ApiProvider and no ShellContext: the page reads nothing, so it shows the same offline.
const show = () =>
  render(
    <ThemeProvider scheme="light">
      <MoneyHelp />
    </ThemeProvider>,
  );

describe("MoneyHelp", () => {
  afterEach(() => jest.restoreAllMocks());

  it("lists web's entries by topic, each with who runs it and its nations", async () => {
    await show();
    expect(screen.getAllByRole("header").map((h) => String(h.props.children))).toEqual(
      MONEY_HELP.groups.map((group) => group.heading),
    );
    for (const group of MONEY_HELP.groups) {
      const block = within(screen.getByTestId(`money-help-${group.id}`));
      expect(block.getAllByRole("link")).toHaveLength(group.entries.length);
      for (const entry of group.entries) {
        expect(block.getByRole("link", { name: entry.name })).toBeOnTheScreen();
        expect(block.getAllByText(entry.line).length).toBeGreaterThan(0);
        expect(block.getAllByText(entry.nations).length).toBeGreaterThan(0);
      }
    }
    expect(screen.getByTestId("money-help-notice")).toHaveTextContent(
      /This list is not advice about your own situation\. Links checked December 2026\.$/,
    );
  });

  it("opens an entry's own site in the browser", async () => {
    jest.useRealTimers();
    const open = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    await show();
    await userEvent.press(screen.getByRole("link", { name: "National Debtline" }));
    expect(open.mock.calls).toEqual([["https://nationaldebtline.org/"]]);
  });

  it("holds at 200% text", async () => {
    await expectHoldsAtDoubleText(<MoneyHelp />);
  });
});

import { render, screen, userEvent, within } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import { MAPPING_HELP, NEW_ACCOUNT_OPTION } from "../../copy/imports";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { AccountMappingPanel } from "./AccountMappingPanel";
import type { AccountMappingPanelProps } from "./AccountMappingPanel";
import { accountMappingPanelStates } from "./AccountMappingPanel.states";

const CURRENT = "11111111-1111-4111-8111-111111111111";
const SAVER = "22222222-2222-4222-8222-222222222222";

const draw = (props: AccountMappingPanelProps) =>
  render(
    <ThemeProvider scheme="light">
      <AccountMappingPanel {...props} />
    </ThemeProvider>,
  );

describe("AccountMappingPanel", () => {
  beforeEach(() => {
    jest.useRealTimers();
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false);
  });

  it("names the step, says how it works, and shows each account with its type in the import", async () => {
    await draw(accountMappingPanelStates.suggested);
    expect(screen.getByRole("header", { name: "Match accounts" })).toBeOnTheScreen();
    expect(screen.getByText(MAPPING_HELP)).toBeOnTheScreen();
    expect(screen.getByText("Listed as a current account in the file")).toBeOnTheScreen();
    expect(screen.getByText("Listed as savings in the file")).toBeOnTheScreen();
  });

  it("shows the chosen account, and says a suggested match was made by name and type", async () => {
    await draw(accountMappingPanelStates.suggested);
    expect(
      screen.getByRole("button", {
        name: "Everyday current account, Everyday current account (Current)",
      }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: `Cash ISA, ${NEW_ACCOUNT_OPTION}` }),
    ).toBeOnTheScreen();
    // Only the account that is on its suggested match carries the note.
    expect(screen.getAllByText("Matched by name and type")).toHaveLength(1);
  });

  it("offers a new account and every existing account, less the ones another row has taken", async () => {
    const user = userEvent.setup();
    await draw({
      ...accountMappingPanelStates.suggested,
      map: { current: CURRENT, isa: null },
    });
    await user.press(screen.getByTestId("account-mapping-isa"));
    const sheet = screen.getByTestId("account-mapping-isa-sheet");
    expect(within(sheet).getByText(NEW_ACCOUNT_OPTION)).toBeOnTheScreen();
    expect(within(sheet).getByText("Cash ISA (Saving)")).toBeOnTheScreen();
    // The current account is already used once, so it is not offered again here.
    expect(within(sheet).queryByText("Everyday current account (Current)")).toBeNull();
  });

  it("calls onChange with an existing account's id, or null for a new account", async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    await draw({ ...accountMappingPanelStates.allNew, onChange });
    await user.press(screen.getByTestId("account-mapping-isa"));
    await user.press(screen.getByTestId(`account-mapping-isa-option-${SAVER}`));
    expect(onChange).toHaveBeenLastCalledWith("isa", SAVER);
    await user.press(screen.getByTestId("account-mapping-current"));
    await user.press(screen.getByTestId(`account-mapping-current-option-${CURRENT}`));
    expect(onChange).toHaveBeenLastCalledWith("current", CURRENT);
  });

  it("sends null when an account goes back to a new account", async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    await draw({ ...accountMappingPanelStates.suggested, onChange });
    await user.press(screen.getByTestId("account-mapping-current"));
    await user.press(screen.getByTestId("account-mapping-current-option-__new__"));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith("current", null);
  });

  it("shows what a new account is saved with, and not on one matched to an existing account", async () => {
    const { accounts, map, ...rest } = accountMappingPanelStates.suggested;
    const details = { interestRate: 4.5 };
    await draw({ ...rest, map, accounts: accounts.map((a) => ({ ...a, details })) });
    for (const { ref } of accounts) {
      const line = screen.queryByTestId(`account-mapping-${ref}-details`);
      if (map[ref]) {
        expect(line).toBeNull();
      } else {
        expect(line).toHaveTextContent("Also saved: interest rate 4.5%");
      }
    }
  });

  it("opens no sheet while disabled", async () => {
    const user = userEvent.setup();
    await draw(accountMappingPanelStates.disabled);
    await user.press(screen.getByTestId("account-mapping-isa"));
    expect(screen.queryByTestId("account-mapping-isa-sheet")).toBeNull();
  });

  it.each(Object.entries(accountMappingPanelStates))(
    "%s holds at 200%% text",
    async (_name, props) => {
      await expectHoldsAtDoubleText(<AccountMappingPanel {...props} />);
    },
  );
});

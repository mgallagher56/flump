import {
  UK_PENSION_INHERITANCE_RULES,
  unusedPensionSavingsLines,
} from "@flump/finance-engine/retirement";
import { render, screen, userEvent } from "@testing-library/react-native";
import { Linking } from "react-native";
import { unusedPensionSavingsDrawer } from "../../features/retirement/rulesDrawers";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { RulesDrawer } from "./RulesDrawer";
import type { RulesDrawerProps } from "./RulesDrawer";
import { rulesDrawerStates } from "./RulesDrawer.states";

const draw = (props: RulesDrawerProps) =>
  render(
    <ThemeProvider scheme="light">
      <RulesDrawer {...props} />
    </ThemeProvider>,
  );
const open = (title: string) => userEvent.setup().press(screen.getByText(title));
const LINES = unusedPensionSavingsLines(UK_PENSION_INHERITANCE_RULES);

describe("RulesDrawer", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("starts closed, as web's quiet drawer, and opens on its control", async () => {
    await draw(rulesDrawerStates.unusedPensionSavings);
    expect(screen.queryByTestId("rules-drawer-body")).toBeNull();
    await open("What happens to unused pension savings");
    expect(screen.getByTestId("rules-drawer-body")).toBeOnTheScreen();
    expect(screen.getByRole("header", { name: "Inheritance tax" })).toBeOnTheScreen();
    expect(screen.getByRole("header", { name: "Thresholds" })).toBeOnTheScreen();
    expect(
      screen.getByRole("header", { name: "Income tax for the person who inherits" }),
    ).toBeOnTheScreen();
    expect(screen.getByText(LINES.checked)).toBeOnTheScreen();
  });

  it("the not yet in force line shows before 6 April 2027, and none from that day", async () => {
    // The rules are enacted; they apply to deaths from 6 April 2027.
    const before = unusedPensionSavingsDrawer("2027-04-05");
    expect(before.sections[0]?.lines).toEqual([LINES.intro, LINES.notBefore]);
    const from = unusedPensionSavingsDrawer("2027-04-06");
    expect(from.sections[0]?.lines).toEqual([LINES.intro]);
    const draft = unusedPensionSavingsDrawer("2027-04-06", {
      ...UK_PENSION_INHERITANCE_RULES,
      status: "draft",
    });
    expect(draft.sections[0]?.lines).toEqual([LINES.intro, LINES.notYetLaw]);
  });

  it("each source opens in the browser as a link", async () => {
    const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    await draw(rulesDrawerStates.selfEmployed);
    await open("Pensions when you are self-employed");
    await userEvent
      .setup()
      .press(screen.getByRole("link", { name: "Tax relief on pension contributions on GOV.UK" }));
    expect(openURL).toHaveBeenCalledWith(
      "https://www.gov.uk/tax-on-your-private-pension/pension-tax-relief",
    );
  });

  it("the self-employed drawer's intro comes first, then every fact", async () => {
    await draw(rulesDrawerStates.selfEmployed);
    await open("Pensions when you are self-employed");
    expect(
      screen.getByText(
        "Shown because your employment type is self-employed. UK rules for the 2026 to 2027 tax year.",
      ),
    ).toBeOnTheScreen();
    // The engine's example: £80 paid with 20% basic rate relief at source is 80 / 0.8 = £100.
    expect(
      screen.getByText(
        "In most personal pensions, the provider adds basic rate tax relief. A payment of £80 becomes £100 in the pension.",
      ),
    ).toBeOnTheScreen();
  });
});

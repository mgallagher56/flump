import { pensionRulesLines } from "@flump/finance-engine/pension";
import { render, screen, userEvent } from "@testing-library/react-native";
import { textStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { PensionRules } from "./PensionRules";
import type { PensionRulesProps } from "./PensionRules";
import { pensionRulesStates } from "./PensionRules.states";

const draw = (props: PensionRulesProps) =>
  render(
    <ThemeProvider scheme="light">
      <PensionRules {...props} />
    </ThemeProvider>,
  );

describe("PensionRules", () => {
  it("starts closed, as web's quiet drawer, and opens on its control", async () => {
    await draw(pensionRulesStates.owner);
    expect(screen.queryByTestId("pension-rules-list")).toBeNull();
    await userEvent.setup().press(screen.getByText("UK pension rules"));
    expect(screen.getByText("Hide UK pension rules")).toBeOnTheScreen();
    expect(screen.getByText("The tax-free lump sum allowance is £268,275.")).toBeOnTheScreen();
  });

  it("the states are the engine's lines for 2026/27, so the gallery shows what the screen does", () => {
    // 58,000 x 13% = 7,540 a year paid in (58,000 x (8% + 5%)).
    expect(
      pensionRulesLines({
        annualPaidIn: 7540,
        methodSet: true,
        isSalarySacrifice: false,
        passEmployerNi: false,
        today: new Date("2026-11-20T12:00:00Z"),
      }),
    ).toEqual(pensionRulesStates.owner.lines);
  });

  it("each line is tabular", async () => {
    await draw(pensionRulesStates.owner);
    await userEvent.setup().press(screen.getByText("UK pension rules"));
    expect(
      textStyle(screen.getByText("The standard annual allowance is £60,000 a year.").props.style)
        .fontVariant,
    ).toEqual(["tabular-nums"]);
  });

  it.each(Object.entries(pensionRulesStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<PensionRules {...props} />);
  });
});

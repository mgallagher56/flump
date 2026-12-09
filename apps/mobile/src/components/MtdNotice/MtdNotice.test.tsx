import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { MtdNotice } from "./MtdNotice";
import type { MtdNoticeProps } from "./MtdNotice";
import { mtdNoticeStates } from "./MtdNotice.states";

const draw = (props: MtdNoticeProps) =>
  render(
    <ThemeProvider scheme="light">
      <MtdNotice {...props} />
    </ThemeProvider>,
  );

describe("MtdNotice", () => {
  it("the general line: web's two sentences and the GOV.UK check link, no details", async () => {
    const onOpenLink = jest.fn();
    await draw({ ...mtdNoticeStates.general, onOpenLink });
    expect(screen.getByTestId("mtd-notice-lead")).toHaveTextContent(
      "Making Tax Digital for Income Tax asks some self-employed people and landlords to keep digital records and send quarterly updates through software. Flump does not send anything to HMRC.",
    );
    expect(screen.queryByRole("button", { name: "Show details" })).toBeNull();
    await userEvent
      .setup()
      .press(screen.getByRole("link", { name: "Check if you need to use it on GOV.UK" }));
    expect(onOpenLink).toHaveBeenCalledWith(
      "https://www.gov.uk/guidance/check-if-youre-eligible-for-making-tax-digital-for-income-tax",
    );
  });

  it("over the threshold: the figure and start date from the engine, the rest behind Show details", async () => {
    await draw(mtdNoticeStates.over);
    expect(screen.getByTestId("mtd-notice-lead")).toHaveTextContent(
      "The self-employed and property income you recorded for the 2024 to 2025 tax year, before expenses, is over £50,000. Making Tax Digital for Income Tax may apply to you from 6 April 2026.",
    );
    expect(
      screen.queryByText(
        "Flump does not send anything to HMRC and is not compatible software for this.",
      ),
    ).toBeNull();
    await userEvent.setup().press(screen.getByRole("button", { name: "Show details" }));
    expect(
      screen.getByText(
        "HMRC works this out from your Self Assessment tax return, not from Flump. Some people are exempt.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByRole("link", { name: "Sign up on GOV.UK" })).toBeOnTheScreen();
  });

  it("nothing for a person outside the rules' audience", async () => {
    await draw(mtdNoticeStates.none);
    expect(screen.queryByTestId("mtd-notice")).toBeNull();
  });

  // "none" draws nothing, so there is nothing to scale.
  it.each(Object.entries(mtdNoticeStates).filter(([, props]) => props.copy !== null))(
    "%s holds at 200%% text",
    async (_n, props) => {
      await expectHoldsAtDoubleText(<MtdNotice {...props} />);
    },
  );
});

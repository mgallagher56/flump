import { render, screen, userEvent } from "@testing-library/react-native";
import { Linking } from "react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { LivingCostsHelp } from "./LivingCostsHelp";
import { livingCostsHelpStates } from "./LivingCostsHelp.states";

describe("LivingCostsHelp", () => {
  afterEach(() => jest.restoreAllMocks());

  it("opens GOV.UK's two pages in the browser and the guide in the app", async () => {
    const open = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    const onOpenGuide = jest.fn();
    await render(
      <ThemeProvider scheme="light">
        <LivingCostsHelp onOpenGuide={onOpenGuide} />
      </ThemeProvider>,
    );
    expect(screen.getByRole("header", { name: "Help with living costs" })).toBeOnTheScreen();
    expect(
      screen.getByText(
        "GOV.UK has pages on benefits and help with bills. Flump does not check who can get them. Some help is different in Scotland, Wales and Northern Ireland.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getAllByRole("link")).toHaveLength(3);
    const user = userEvent.setup();
    await user.press(screen.getByRole("link", { name: "Find a benefits calculator on GOV.UK" }));
    await user.press(
      screen.getByRole("link", { name: "Read about Council Tax Reduction on GOV.UK" }),
    );
    expect(open.mock.calls).toEqual([
      ["https://www.gov.uk/benefits-calculators"],
      ["https://www.gov.uk/apply-council-tax-reduction"],
    ]);
    expect(onOpenGuide).not.toHaveBeenCalled();
    await user.press(screen.getByRole("link", { name: "Read the guide: Help with living costs" }));
    expect(onOpenGuide.mock.calls).toEqual([["help-with-living-costs"]]);
    expect(open).toHaveBeenCalledTimes(2);
  });

  it.each(Object.entries(livingCostsHelpStates))("%s holds at 200%% text", async (_n, props) => {
    await expectHoldsAtDoubleText(<LivingCostsHelp {...props} />);
  });
});

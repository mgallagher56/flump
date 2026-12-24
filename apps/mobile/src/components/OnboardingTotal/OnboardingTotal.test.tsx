import { render, screen } from "@testing-library/react-native";
import { asElement } from "../../testing/hostTree";
import type { HasProps } from "../../testing/hostTree";
import { textStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { Text } from "../Text/Text";
import { OnboardingTotal } from "./OnboardingTotal";
import type { OnboardingTotalProps } from "./OnboardingTotal";
import { onboardingTotalStates as states } from "./OnboardingTotal.states";

const show = (props: OnboardingTotalProps) =>
  render(
    <ThemeProvider scheme="light">
      <OnboardingTotal {...props}>
        <Text>Buttons</Text>
      </OnboardingTotal>
    </ThemeProvider>,
  );
const bars = () => screen.getByTestId("onboarding-total-bars", { includeHiddenElements: true });

describe("OnboardingTotal", () => {
  it("says the figure, that it is estimated, and what it is made of", async () => {
    await show(states.pay);
    expect(screen.getByTestId("onboarding-total-figure")).toHaveTextContent("£2,213");
    expect(screen.getByText("Estimated")).toBeOnTheScreen();
    expect(screen.getByLabelText("Tax and National Insurance: £453")).toBeOnTheScreen();
    expect(screen.getByLabelText("You keep")).toBeOnTheScreen();
    expect(screen.getByText("Before any pension contribution")).toBeOnTheScreen();
    expect(screen.getByText("Buttons")).toBeOnTheScreen();
  });

  it("an unknown figure reads Not set, with no estimate to speak of", async () => {
    await show(states.notSet);
    expect(screen.getByTestId("onboarding-total-figure")).toHaveTextContent("Not set");
    expect(screen.queryByText("Estimated")).toBeNull();
    expect(screen.queryByText(/£/)).toBeNull();
  });

  it("the parts share one bar by size; a comparison sets them one under the other", async () => {
    await show(states.pay);
    expect(bars().children.map((bar) => barStyle(bar).flexGrow)).toEqual([2213, 453]);
    await screen.unmount();
    await show(states.netWorth);
    expect(bars().children.map((bar) => barStyle(bar).width)).toEqual(["100%", "24%"]);
  });

  it("a typed figure has no bar, as there is nothing to break down", async () => {
    await show(states.typed);
    expect(
      screen.queryByTestId("onboarding-total-bars", { includeHiddenElements: true }),
    ).toBeNull();
  });

  it("a refused figure is its line in place of a number", async () => {
    await show(states.refused);
    expect(screen.getByTestId("onboarding-total-refusal")).toBeOnTheScreen();
    expect(screen.queryByTestId("onboarding-total-figure")).toBeNull();
  });

  it("brief keeps the figure, its bar and the buttons", async () => {
    await show(states.brief);
    expect(screen.getByTestId("onboarding-total-figure")).toHaveTextContent("£2,213");
    expect(bars().children).toHaveLength(2);
    expect(screen.getByText("Buttons")).toBeOnTheScreen();
    expect(screen.queryByText("You keep")).toBeNull();
    expect(screen.queryByText("Before any pension contribution")).toBeNull();
  });

  it("figure keeps the figure alone", async () => {
    await show(states.figure);
    expect(screen.getByTestId("onboarding-total-figure")).toHaveTextContent("£2,213");
    expect(screen.queryByText("Buttons")).toBeNull();
    expect(screen.queryByText("Before any pension contribution")).toBeNull();
  });

  it.each(Object.entries(states))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<OnboardingTotal {...props} />);
  });
});

const barStyle = (bar: HasProps | string) => textStyle(asElement(bar)?.props.style);

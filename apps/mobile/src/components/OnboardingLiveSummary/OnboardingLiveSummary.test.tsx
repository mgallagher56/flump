import { render, screen } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { OnboardingLiveSummary } from "./OnboardingLiveSummary";
import type { OnboardingLiveSummaryProps } from "./OnboardingLiveSummary";
import { onboardingLiveSummaryStates as states } from "./OnboardingLiveSummary.states";

async function bar(props: OnboardingLiveSummaryProps) {
  await render(
    <ThemeProvider scheme="light">
      <OnboardingLiveSummary {...props} />
    </ThemeProvider>,
  );
}

describe("OnboardingLiveSummary", () => {
  it("unknown reads Not set, never £0", async () => {
    await bar(states.notSet);
    expect(screen.getByText("Monthly take-home pay (estimate)")).toBeOnTheScreen();
    expect(screen.getByTestId("onboarding-live-summary-figure")).toHaveTextContent("Not set");
    expect(screen.queryByText(/£0/)).toBeNull();
  });

  it("an estimate, with the region assumption when no region is chosen", async () => {
    await bar(states.assumingRegion);
    expect(screen.getByTestId("onboarding-live-summary-figure")).toHaveTextContent("£2,870");
    expect(screen.getByText("Uses England, Wales and Northern Ireland rates.")).toBeOnTheScreen();
  });

  it("the engine's note says why the figure moved", async () => {
    await bar(states.withNote);
    expect(screen.getByText("Now includes your 5% pension and student loan")).toBeOnTheScreen();
  });

  it("a typed take-home is not called an estimate", async () => {
    await bar(states.typed);
    expect(screen.getByText("Monthly take-home pay")).toBeOnTheScreen();
    expect(screen.queryByText(/estimate/)).toBeNull();
  });

  it("a refused figure is one line in place of the figure, with no notes", async () => {
    await bar({ ...states.refused, assumingRegion: true });
    expect(screen.getByTestId("onboarding-live-summary-refusal")).toBeOnTheScreen();
    expect(screen.queryByTestId("onboarding-live-summary-figure")).toBeNull();
    expect(screen.queryByTestId("onboarding-live-summary-assumption")).toBeNull();
  });

  it.each(Object.entries(states))("%s holds at 200%% text", async (_n, props) => {
    await expectHoldsAtDoubleText(<OnboardingLiveSummary {...props} />);
  });
});

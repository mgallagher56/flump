import { fireEvent, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { HideAmountsContext } from "../../theme/hideAmounts";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { Text } from "../Text/Text";
import { HomeCard } from "./HomeCard";
import type { HomeCardProps } from "./HomeCard";
import { homeCardStates } from "./HomeCard.states";

const draw = (props: HomeCardProps, hidden = false) =>
  render(
    <ThemeProvider scheme="light">
      <HideAmountsContext.Provider value={{ hidden }}>
        <HomeCard {...props} />
      </HideAmountsContext.Provider>
    </ThemeProvider>,
  );

describe("HomeCard", () => {
  it("names its section, reads its label and figure as one, and opens its page from either place", async () => {
    const onPress = jest.fn();
    await draw({ ...homeCardStates.amount, link: { label: "Open savings", onPress } });
    expect(screen.getByRole("header", { name: "Savings" })).toBeOnTheScreen();
    expect(screen.getByLabelText("Savings and investments, £21,050").props.accessible).toBe(true);
    await fireEvent.press(screen.getByRole("link", { name: "Open savings" }));
    await fireEvent.press(screen.getByTestId("home-card-savings-press"));
    expect(onPress).toHaveBeenCalledTimes(2);
    // One way in for a screen reader: the link.
    expect(screen.getByTestId("home-card-savings-press").props.accessible).toBe(false);
  });

  it("opens the working from its corner without opening the page", async () => {
    const onPress = jest.fn();
    await draw({ ...homeCardStates.amount, link: { label: "Open savings", onPress } });
    await fireEvent.press(
      screen.getByRole("button", { name: "How savings and investments is worked out" }),
    );
    expect(screen.getByTestId("home-card-savings-working-body")).toHaveTextContent(/£13,550/);
    expect(
      await fireEvent(screen.getByTestId("home-card-savings-reading"), "startShouldSetResponder"),
    ).toBe(true);
    expect(onPress).not.toHaveBeenCalled();
  });

  it("an estimate's pill opens the sentence, and says it", async () => {
    const say = jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockReturnValue();
    await draw(homeCardStates.estimate);
    const { label, sentence } = homeCardStates.estimate.estimate;
    expect(screen.queryByText(sentence)).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: label }));
    expect(screen.getByText(sentence)).toBeOnTheScreen();
    expect(say).toHaveBeenCalledWith(sentence);
    say.mockRestore();
  });

  it("an unknown figure is Not set, never £0, with no estimate and no working", async () => {
    await draw({
      ...homeCardStates.estimate,
      figure: null,
      working: homeCardStates.amount.working,
    });
    expect(screen.getByLabelText("Tax due this tax year, Not set")).toBeOnTheScreen();
    expect(screen.queryByText("£0")).toBeNull();
    expect(screen.queryAllByRole("button")).toEqual([]);
  });

  it("with amounts hidden: pounds and the working are hidden, a date is not", async () => {
    await draw(homeCardStates.amount, true);
    expect(screen.getByLabelText("Savings and investments, Hidden")).toBeOnTheScreen();
    expect(screen.queryByText("£21,050")).toBeNull();
    expect(screen.queryByTestId("home-card-savings-working-trigger")).toBeNull();
    await screen.unmount();
    await draw(homeCardStates.date, true);
    expect(screen.getByText("January 2030")).toBeOnTheScreen();
  });

  it("draws what it is given between the line and the link", async () => {
    await draw({ ...homeCardStates.amount, children: <Text testID="graph">Graph</Text> });
    const ids = JSON.stringify(screen.toJSON());
    expect(ids.indexOf("home-card-savings-line")).toBeLessThan(ids.indexOf('"graph"'));
    expect(ids.indexOf('"graph"')).toBeLessThan(ids.indexOf("home-card-savings-link"));
  });

  it.each(Object.entries(homeCardStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<HomeCard {...props} />);
  });
});

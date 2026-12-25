import { fireEvent, render, screen } from "@testing-library/react-native";
import type { ComponentProps } from "react";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { PlusBenefits } from "./PlusBenefits";
import { plusBenefitsStates as states } from "./PlusBenefits.states";

const show = (props: ComponentProps<typeof PlusBenefits>) =>
  render(
    <ThemeProvider scheme="light">
      <PlusBenefits {...props} />
    </ThemeProvider>,
  );

const WORK = "If you work for yourself";

const titles = () =>
  ["Charts of your own", "More than one plan", "Answers from your own figures", WORK].filter(
    (title) => screen.queryByRole("header", { name: title }),
  );
const place = (id: string) => JSON.stringify(screen.toJSON()).indexOf(`"testID":"${id}"`);

describe("PlusBenefits", () => {
  it("puts what most people can use first, or work for those who work for themselves", async () => {
    await show(states.onFree);
    expect(titles()).toHaveLength(4);
    expect(place("plus-charts")).toBeLessThan(place("plus-plans"));
    expect(place("plus-plans")).toBeLessThan(place("plus-connect-ai"));
    expect(place("plus-connect-ai")).toBeLessThan(place("plus-work"));
    await screen.unmount();
    await show(states.worksForSelf);
    expect(place("plus-work")).toBeLessThan(place("plus-charts"));
  });

  it("offers Plus under each part, and to nobody who has it", async () => {
    const onGet = jest.fn();
    await show({ ...states.onFree, onGet });
    for (const button of screen.getAllByRole("button", { name: "Get Flump Plus" })) {
      await fireEvent.press(button);
    }
    expect(onGet).toHaveBeenCalledTimes(4);
    await screen.unmount();
    await show(states.onPlus);
    expect(screen.queryByRole("button", { name: "Get Flump Plus" })).toBeNull();
  });

  it("leaves out what is closed to this person", async () => {
    await show(states.outsideUk);
    expect(titles()).toEqual(["Answers from your own figures", WORK]);
    expect(screen.queryByText(/receipt/)).toBeNull();
  });

  it("holds at 200% text", async () => {
    await expectHoldsAtDoubleText(<PlusBenefits {...states.onFree} />);
  });
});

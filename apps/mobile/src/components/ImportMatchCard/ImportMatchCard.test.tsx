import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { ImportMatchCard } from "./ImportMatchCard";
import type { ImportMatchCardProps } from "./ImportMatchCard";
import { importMatchCardStates } from "./ImportMatchCard.states";

const draw = (props: ImportMatchCardProps) =>
  render(
    <ThemeProvider scheme="light">
      <ImportMatchCard {...props} />
    </ThemeProvider>,
  );

describe("ImportMatchCard", () => {
  it("says which of the two is not kept", async () => {
    await draw(importMatchCardStates.file);
    expect(screen.getByLabelText("Cash and emergency savings, £5,000, not kept")).toBeOnTheScreen();
    expect(screen.getByLabelText("Easy access saver, £6,250")).toBeOnTheScreen();
    expect(screen.getByLabelText("Cash ISA, £3,000")).toBeOnTheScreen();
    await screen.unmount();
    await draw(importMatchCardStates.saved);
    expect(screen.getByLabelText("Cash and emergency savings, £5,000")).toBeOnTheScreen();
    expect(screen.getByLabelText("Cash ISA, £3,000, not kept")).toBeOnTheScreen();
    await screen.unmount();
    await draw(importMatchCardStates.both);
    expect(screen.queryByLabelText(/not kept/)).toBeNull();
  });

  it("adds up a long list from the file", async () => {
    await draw(importMatchCardStates.manyRows);
    // By hand: 340 + 145 + 210 + 60 = 755.
    expect(screen.getByLabelText("4 budget lines, £755")).toBeOnTheScreen();
  });

  it("names the choice by the set-up answer it is for", async () => {
    const user = userEvent.setup();
    const onPick = jest.fn();
    await draw({ ...importMatchCardStates.file, onPick });
    expect(screen.getByLabelText("Which to keep for Cash and emergency savings")).toBeOnTheScreen();
    expect(
      screen.getByRole("radio", { name: "Use my file" }).props.accessibilityState,
    ).toMatchObject({ checked: true });
    await user.press(screen.getByRole("radio", { name: "Keep both" }));
    expect(onPick).toHaveBeenCalledWith("both");
  });

  it.each(Object.entries(importMatchCardStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<ImportMatchCard {...props} />);
  });
});

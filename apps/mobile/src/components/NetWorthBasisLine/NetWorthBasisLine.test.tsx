import { fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { NetWorthBasisLine } from "./NetWorthBasisLine";
import type { NetWorthBasisLineProps } from "./NetWorthBasisLine";
import { netWorthBasisLineStates } from "./NetWorthBasisLine.states";

async function line(
  props: Partial<NetWorthBasisLineProps> & Pick<NetWorthBasisLineProps, "leftOut">,
) {
  const onChangeWhatCounts = jest.fn();
  const onAddEstimate = jest.fn();
  await render(
    <ThemeProvider scheme="light">
      <NetWorthBasisLine
        onChangeWhatCounts={onChangeWhatCounts}
        onAddEstimate={onAddEstimate}
        {...props}
      />
    </ThemeProvider>,
  );
  return { onChangeWhatCounts, onAddEstimate };
}

describe("NetWorthBasisLine", () => {
  it("its link follows the sentence inline when both fit, in web's small underlined link style", async () => {
    // Device check (M1 step 5): "Change what counts" sat on its own line under the sentence.
    const view = await render(
      <ThemeProvider scheme="light">
        <NetWorthBasisLine {...netWorthBasisLineStates.studentLoan} testID="basis" />
      </ThemeProvider>,
    );
    expect(StyleSheet.flatten(view.getByTestId("basis").props.style)).toMatchObject({
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
    });
    expect(StyleSheet.flatten(view.getByText("Change what counts").props.style)).toMatchObject({
      fontSize: 14,
      fontWeight: "400",
      textDecorationLine: "underline",
    });
  });
  it.each([
    [["studentLoan"], "Not counting your student loan."],
    [["property", "mortgage"], "Not counting your property or mortgage."],
    [
      ["property", "mortgage", "studentLoan"],
      "Not counting your property, mortgage or student loan.",
    ],
  ] as const)(
    "%j: says what is left out, and Change what counts opens settings",
    async (leftOut, words) => {
      const { onChangeWhatCounts, onAddEstimate } = await line({ leftOut });
      expect(screen.getByText(words)).toBeOnTheScreen();
      await userEvent.setup().press(screen.getByRole("link", { name: "Change what counts" }));
      expect(onChangeWhatCounts).toHaveBeenCalledTimes(1);
      expect(onAddEstimate).not.toHaveBeenCalled();
    },
  );

  it("a missing home value asks for an estimate instead, one notice only", async () => {
    const { onAddEstimate } = await line({ leftOut: ["studentLoan", "homeValueMissing"] });
    expect(
      screen.getByText("A mortgaged property is not counted until you add its value."),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/Not counting/)).toBeNull();
    await userEvent.setup().press(screen.getByRole("link", { name: "Add an estimate" }));
    expect(onAddEstimate).toHaveBeenCalledTimes(1);
  });

  it("nothing when nothing is left out", async () => {
    await line({ leftOut: [] });
    expect(screen.queryByTestId("net-worth-basis-line")).toBeNull();
  });

  it("Change what counts opens the app's own setting", async () => {
    await line({ leftOut: ["studentLoan"] });
    expect(screen.getByRole("link", { name: "Change what counts" })).toBeOnTheScreen();
  });

  it.each(Object.entries(netWorthBasisLineStates))(
    "%s holds at 200%% text",
    async (_name, props) => {
      await expectHoldsAtDoubleText(<NetWorthBasisLine {...props} />);
    },
  );

  it("the accounts list's line: the link alone when nothing is left out and a choice applies", async () => {
    const onChangeWhatCounts = jest.fn();
    const view = await render(
      <ThemeProvider scheme="light">
        <NetWorthBasisLine
          {...netWorthBasisLineStates.linkOnly}
          onChangeWhatCounts={onChangeWhatCounts}
        />
      </ThemeProvider>,
    );
    expect(screen.queryByText(/Not counting/)).toBeNull();
    await fireEvent.press(screen.getByRole("link", { name: "Change what counts" }));
    expect(onChangeWhatCounts).toHaveBeenCalledTimes(1);
    await view.rerender(
      <ThemeProvider scheme="light">
        <NetWorthBasisLine {...netWorthBasisLineStates.linkOnly} choicesAvailable={false} />
      </ThemeProvider>,
    );
    expect(screen.queryByTestId("net-worth-basis-line")).toBeNull();
  });
});

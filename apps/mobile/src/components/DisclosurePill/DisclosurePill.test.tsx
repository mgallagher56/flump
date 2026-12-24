import { dark, light } from "@flump/tokens/native";
import { render, screen, userEvent } from "@testing-library/react-native";
import { viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { DisclosurePill } from "./DisclosurePill";
import { disclosurePillStates } from "./DisclosurePill.states";

const pill = () => viewStyle(screen.getByTestId("d-pill").props.style);

const atScale = (textScale: number) => (
  <ThemeProvider scheme="light" textScale={textScale}>
    <DisclosurePill {...disclosurePillStates.closed} quiet testID="d" />
  </ThemeProvider>
);

describe("DisclosurePill", () => {
  it.each([
    ["light", light],
    ["dark", dark],
  ] as const)("in %s, is an outlined pill inside a full touch target", async (scheme, set) => {
    await render(
      <ThemeProvider scheme={scheme}>
        <DisclosurePill {...disclosurePillStates.closed} testID="d" />
      </ThemeProvider>,
    );
    expect(pill()).toMatchObject({
      borderWidth: 1,
      borderColor: set.colors["border.strong"],
      borderRadius: 12,
      minHeight: 32,
    });
    expect(viewStyle(screen.getByTestId("d").props.style).minHeight).toBe(48);
  });

  it("keeps its full touch target from moving it in a line of wrapping words", async () => {
    await render(
      <ThemeProvider scheme="light">
        <DisclosurePill {...disclosurePillStates.closed} quiet testID="d" />
      </ThemeProvider>,
    );
    const { parent } = screen.getByTestId("d");
    expect(parent).toHaveStyle({ alignSelf: "flex-start" });
    expect(viewStyle(parent?.props.style).marginVertical).toBeUndefined();
  });

  it("says whether it is open, and calls back on a press", async () => {
    const onPress = jest.fn();
    const view = await render(
      <ThemeProvider scheme="light">
        <DisclosurePill {...disclosurePillStates.closed} onPress={onPress} />
      </ThemeProvider>,
    );
    const closed = screen.getByRole("button", { name: "Show details" });
    expect(closed.props.accessibilityState).toMatchObject({ expanded: false });
    await userEvent.setup().press(closed);
    expect(onPress).toHaveBeenCalledTimes(1);
    await view.rerender(
      <ThemeProvider scheme="light">
        <DisclosurePill {...disclosurePillStates.open} />
      </ThemeProvider>,
    );
    expect(
      screen.getByRole("button", { name: "Hide details" }).props.accessibilityState,
    ).toMatchObject({ expanded: true });
  });

  it("keeps clear of its neighbours at large text, where the pill fills its target", async () => {
    const view = await render(atScale(1.1));
    expect(viewStyle(screen.getByTestId("d").props.style).marginVertical).toBe(-12);
    await view.rerender(atScale(2));
    expect(viewStyle(screen.getByTestId("d").props.style).marginVertical).toBe(0);
  });

  it.each(Object.entries(disclosurePillStates))("%s holds at 200%% text", async (_n, props) => {
    await expectHoldsAtDoubleText(<DisclosurePill {...props} />);
  });
});

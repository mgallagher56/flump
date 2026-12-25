import { dark, light } from "@flump/tokens/native";
import { render, screen, userEvent } from "@testing-library/react-native";
import { stringProp } from "../../testing/hostTree";
import { textStyle, viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { AreaTabs } from "./AreaTabs";
import type { AreaTabsProps } from "./AreaTabs";
import { areaTabsStates } from "./AreaTabs.states";

const draw = (props: AreaTabsProps, scheme: "light" | "dark" = "light") =>
  render(
    <ThemeProvider scheme={scheme}>
      <AreaTabs {...props} />
    </ThemeProvider>,
  );

const line = (key: string) =>
  viewStyle(screen.getByTestId(`area-tab-${key}`).props.style).borderBottomColor;

describe("AreaTabs", () => {
  it("is a link for each page in order, saying which row it is in, the current one selected", async () => {
    await draw(areaTabsStates.income);
    const links = screen.getAllByRole("link");
    expect(links.map((link) => stringProp(link, "accessibilityLabel"))).toEqual([
      "Income",
      "Self Assessment",
      "Work log and invoicing",
    ]);
    expect(links[1]?.props.accessibilityHint).toBe("Income pages, 2 of 3");
    expect(screen.getAllByRole("link", { selected: true })).toEqual([links[1]]);
  });

  it("draws a long name short and keeps the whole one for a screen reader", async () => {
    await draw(areaTabsStates.income);
    expect(screen.getByText("Work log")).toBeOnTheScreen();
    expect(screen.queryByText("Work log and invoicing")).toBeNull();
    expect(screen.getByRole("link", { name: "Work log and invoicing" })).toBeOnTheScreen();
  });

  it("tells which page was picked; the current one does nothing", async () => {
    const onSelect = jest.fn();
    await draw({ ...areaTabsStates.income, onSelect });
    const user = userEvent.setup();
    await user.press(screen.getByRole("link", { name: "Self Assessment" }));
    expect(onSelect).not.toHaveBeenCalled();
    await user.press(screen.getByRole("link", { name: "Income" }));
    expect(onSelect.mock.calls).toEqual([["takeHome"]]);
  });

  it("picks a page on the first press with the keyboard open under it, as on Profile", async () => {
    await draw(areaTabsStates.income);
    const [scroller] = screen.container.queryAll(
      (node) => node.props.keyboardShouldPersistTaps !== undefined,
    );
    expect(scroller?.props.keyboardShouldPersistTaps).toBe("handled");
  });

  it("draws nothing for one page", async () => {
    await draw(areaTabsStates.onePage);
    expect(screen.queryByTestId("area-tabs")).toBeNull();
  });

  it.each([
    ["light", light],
    ["dark", dark],
  ] as const)("%s: the current page has a line as well as a colour", async (scheme, theme) => {
    await draw(areaTabsStates.income, scheme);
    expect(line("tax")).toBe(theme.colors.primary);
    expect(line("takeHome")).toBe("transparent");
    expect(textStyle(screen.getByText("Self Assessment").props.style).color).toBe(
      theme.colors.primary,
    );
    expect(textStyle(screen.getByText("Income").props.style).color).toBe(
      theme.colors["text.secondary"],
    );
  });

  it("holds at 200% text", async () => {
    await expectHoldsAtDoubleText(<AreaTabs {...areaTabsStates.fourPages} />);
  });
});

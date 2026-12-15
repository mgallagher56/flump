import { render, screen, within } from "@testing-library/react-native";
import { AtPageWidth, styleOf } from "../../testing/pageLayout";
import { layOutScreen } from "../../testing/pageWidth";
import { isStyle, viewStyle } from "../../testing/styles";
import { usePageLayout } from "../../theme/pageColumn";
import { Text } from "../Text/Text";
import { ListDetailLayout } from "./ListDetailLayout";
import type { ListDetailLayoutProps } from "./ListDetailLayout";
import { listDetailLayoutStates } from "./ListDetailLayout.states";

/** The layout on a wide page this wide, or on a phone (null). */
const draw = (props: ListDetailLayoutProps, width: number | null = 1024) =>
  render(
    <AtPageWidth width={width}>
      <ListDetailLayout {...props} />
    </AtPageWidth>,
  );

function LayoutProbe() {
  const { wide, contentWidth } = usePageLayout();
  return <Text testID="probe">{`${wide} ${contentWidth}`}</Text>;
}

/** The room either side of the detail page's content. */
const paneSide = () => {
  const [scroller] = screen.getByTestId("detail-page").children;
  const style: unknown =
    typeof scroller === "string" ? null : scroller?.props.contentContainerStyle;
  return isStyle(style) ? viewStyle(style).paddingHorizontal : undefined;
};

describe("ListDetailLayout", () => {
  it("on a wide page: the list in a 320 column that scrolls on its own, the detail filling the rest", async () => {
    await draw(listDetailLayoutStates.picked);
    expect(styleOf("list-detail")).toMatchObject({ flexDirection: "row", flexGrow: 1 });
    expect(styleOf("list-detail-list")).toMatchObject({ width: 320, flexShrink: 0 });
    expect(screen.getByTestId("list-detail-list").type).toBe("RCTScrollView");
    expect(styleOf("list-detail-detail")).toMatchObject({ flex: 1, borderLeftWidth: 1 });
    const detail = within(screen.getByTestId("list-detail-detail"));
    expect(detail.getByText("Preferences: how Flump behaves.")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Preferences" })).toBeSelected();
    expect(screen.getByRole("button", { name: "Profile" })).not.toBeSelected();
  });

  it("takes the list width it is given", async () => {
    await draw(listDetailLayoutStates.narrowList);
    expect(styleOf("list-detail-list")).toMatchObject({ width: 280 });
  });

  it("a page in the detail is a pane: no safe-area edge, no gutter, at most 720 in its middle", async () => {
    await draw(listDetailLayoutStates.picked);
    const page = screen.getByTestId("detail-page");
    // The page around it pads the safe areas.
    expect(page).toHaveProp("edges", { top: "off", right: "off", bottom: "off", left: "off" });
    await layOutScreen("detail-page", 600);
    expect(paneSide()).toBe(0);
    // 1000 wide: (1000 - 720) / 2 = 140 either side.
    await layOutScreen("detail-page", 1000);
    expect(paneSide()).toBe(140);
  });

  it("nothing picked: the empty detail", async () => {
    await draw(listDetailLayoutStates.empty);
    expect(
      within(screen.getByTestId("list-detail-detail")).getByText("Pick a page from the list."),
    ).toBeOnTheScreen();
  });

  it("the list is laid out as a phone's column, never told the page is wide", async () => {
    await draw({ list: <LayoutProbe />, detail: null });
    expect(String(screen.getByTestId("probe").props.children)).toBe("false 320");
  });

  it("on a phone, or a page that is not wide: the list alone, the detail never drawn", async () => {
    await draw(listDetailLayoutStates.picked, null);
    expect(screen.getByRole("button", { name: "Preferences" })).toBeOnTheScreen();
    expect(screen.queryByTestId("list-detail-list")).toBeNull();
    expect(screen.queryByTestId("list-detail-detail")).toBeNull();
    expect(screen.queryByText("Preferences: how Flump behaves.")).toBeNull();
    // Under 840 a wide page is still one column.
    await draw(listDetailLayoutStates.picked, 839);
    expect(screen.queryByTestId("list-detail-detail")).toBeNull();
  });
});

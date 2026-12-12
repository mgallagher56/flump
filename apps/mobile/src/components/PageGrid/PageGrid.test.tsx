import { render, screen, within } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { stringProp } from "../../testing/hostTree";
import { viewStyle } from "../../testing/styles";
import { pageLayoutFor, PageLayoutContext, usePageLayout } from "../../theme/pageColumn";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { Text } from "../Text/Text";
import { PageGrid } from "./PageGrid";
import type { PageGridProps } from "./PageGrid";
import { pageGridStates } from "./PageGrid.states";

/** The grid on a page this wide; null draws it outside any page, as on a phone. */
const draw = (props: PageGridProps, width: number | null = 1024) => {
  const grid = <PageGrid {...props} />;
  return render(
    <ThemeProvider scheme="light">
      {width === null ? (
        grid
      ) : (
        // The 40 point gutter either side, as Screen gives a wide page from 840.
        <PageLayoutContext.Provider value={pageLayoutFor("wide", width, 40)}>
          {grid}
        </PageLayoutContext.Provider>
      )}
    </ThemeProvider>,
  );
};

/** The card ids in each row, top to bottom. */
const rows = () =>
  screen.queryAllByTestId(/^page-grid-row-/).map((row) =>
    within(row)
      .queryAllByTestId(/^card-/)
      .map((card) => stringProp(card, "testID")),
  );

/** How many empty shares a row keeps beside its cards. */
const empties = (r: number) =>
  within(screen.getByTestId(`page-grid-row-${r}`)).queryAllByTestId("page-grid-empty").length;

function LayoutProbe({ id }: { id: string }) {
  const { wide, columns } = usePageLayout();
  return <Text testID={id}>{`${wide} ${columns}`}</Text>;
}

describe("PageGrid", () => {
  it("with gap 3: 12 down the phone's column, and 12 between rows and cells on a wide page", async () => {
    await draw(pageGridStates.closeGap, null);
    expect(viewStyle(screen.getByTestId("page-grid").props.style)).toMatchObject({ gap: 12 });
    await screen.rerender(
      <ThemeProvider scheme="light">
        <PageLayoutContext.Provider value={pageLayoutFor("wide", 840, 40)}>
          <PageGrid {...pageGridStates.closeGap} />
        </PageLayoutContext.Provider>
      </ThemeProvider>,
    );
    expect(viewStyle(screen.getByTestId("page-grid").props.style)).toMatchObject({ gap: 12 });
    expect(viewStyle(screen.getByTestId("page-grid-row-0").props.style)).toMatchObject({
      flexDirection: "row",
      gap: 12,
    });
    // Three cards, odd rule off: the last keeps a cell's width beside an empty share.
    expect(rows()).toEqual([["card-Card 1", "card-Card 2"], ["card-Card 3"]]);
    expect(empties(1)).toBe(1);
  });

  it("on a phone (no wide page) is one column with the page's gap, in order", async () => {
    await draw(pageGridStates.twoAcross, null);
    expect(screen.queryAllByTestId(/^page-grid-row-/)).toHaveLength(0);
    expect(viewStyle(screen.getByTestId("page-grid").props.style)).toMatchObject({ gap: 16 });
    expect(screen.getAllByTestId(/^card-/).map((c) => stringProp(c, "testID"))).toEqual([
      "card-Card 1",
      "card-Card 2",
      "card-Card 3",
      "card-Card 4",
    ]);
  });

  it("under 840 a wide page is still one column", async () => {
    await draw(pageGridStates.twoAcross, 839);
    expect(screen.queryAllByTestId(/^page-grid-row-/)).toHaveLength(0);
  });

  it("from 840 puts two cards in each row, in reading order, rows stretched to one height", async () => {
    await draw(pageGridStates.twoAcross, 840);
    expect(rows()).toEqual([
      ["card-Card 1", "card-Card 2"],
      ["card-Card 3", "card-Card 4"],
    ]);
    expect(viewStyle(screen.getByTestId("page-grid-row-0").props.style)).toMatchObject({
      flexDirection: "row",
      alignItems: "stretch",
      gap: 16,
    });
  });

  it("stays at two across at 1024 unless the grid allows three", async () => {
    await draw(pageGridStates.threeAcross, 1023);
    expect(rows()).toHaveLength(3);
    await draw(pageGridStates.threeAcross, 1024);
    expect(rows()).toEqual([
      ["card-Card 1", "card-Card 2", "card-Card 3"],
      ["card-Card 4", "card-Card 5", "card-Card 6"],
    ]);
    await draw(pageGridStates.twoAcross, 1376);
    expect(rows()).toEqual([
      ["card-Card 1", "card-Card 2"],
      ["card-Card 3", "card-Card 4"],
    ]);
  });

  it("an odd last card runs the whole row (web's odd rule), or keeps a cell's width when told", async () => {
    await draw(pageGridStates.oddLast);
    expect(rows()).toEqual([["card-Card 1", "card-Card 2"], ["card-Card 3"]]);
    expect(empties(1)).toBe(0);
    await draw(pageGridStates.oddLastKept);
    expect(rows()).toEqual([["card-Card 1", "card-Card 2"], ["card-Card 3"]]);
    expect(empties(1)).toBe(1);
  });

  it("a full-width item takes a row of its own between the others", async () => {
    await draw(pageGridStates.withFullItem);
    expect(rows()).toEqual([
      ["card-Card 1", "card-Card 2"],
      ["card-Card 3", "card-Card 4"],
    ]);
    const all = screen.getAllByTestId(/^card-/).map((c) => stringProp(c, "testID"));
    expect(all).toEqual([
      "card-Card 1",
      "card-Card 2",
      "card-Full width",
      "card-Card 3",
      "card-Card 4",
    ]);
    expect(screen.getByTestId("full-item")).toBeOnTheScreen();
  });

  it("lays each cell out as a phone page, so nothing inside it spreads out again", async () => {
    const cells: Array<ReactNode> = [
      <LayoutProbe key="a" id="a" />,
      <LayoutProbe key="b" id="b" />,
      <PageGrid.Item key="c" span="full">
        <LayoutProbe id="c" />
      </PageGrid.Item>,
    ];
    await draw({ children: cells }, 1024);
    expect(screen.getByTestId("a").props.children).toBe("false 1");
    expect(screen.getByTestId("b").props.children).toBe("false 1");
    // A full-width item has the page's whole width, so it keeps the page's layout.
    expect(screen.getByTestId("c").props.children).toBe("true 3");
  });

  it("with one column on a wide page lays every cell out narrow, full-width ones too", async () => {
    const cells: Array<ReactNode> = [
      <LayoutProbe key="a" id="a" />,
      <PageGrid.Item key="b" span="full">
        <LayoutProbe id="b" />
      </PageGrid.Item>,
    ];
    await draw({ children: cells, maxColumns: 1 }, 1024);
    expect(rows()).toEqual([]);
    expect(screen.getByTestId("a").props.children).toBe("false 1");
    expect(screen.getByTestId("b").props.children).toBe("false 1");
  });
});

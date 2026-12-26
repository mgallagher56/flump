import { render, screen, within } from "@testing-library/react-native";
import { useEffect } from "react";
import type { ReactNode } from "react";
import { stringProp } from "../../testing/hostTree";
import { drawnBoxes, staleShares } from "../../testing/keptShares";
import { gridLines } from "../../testing/pageGrid";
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

/** The card ids in each line, top to bottom. */
const rows = () =>
  gridLines().map((line) =>
    line.flatMap((cell) =>
      within(cell)
        .queryAllByTestId(/^card-/)
        .map((card) => stringProp(card, "testID")),
    ),
  );

/** How many empty shares a line keeps beside its cards. */
const empties = (r: number) =>
  (gridLines()[r] ?? []).filter((cell) => stringProp(cell, "testID") === "page-grid-empty").length;

function LayoutProbe({ id }: { id: string }) {
  const { wide, columns } = usePageLayout();
  return <Text testID={id}>{`${wide} ${columns}`}</Text>;
}

/** The ids of the cells mounted, in order: a cell drawn afresh would be counted again. */
const mounts: Array<string> = [];

function Mounted({ id }: { id: string }) {
  useEffect(() => {
    mounts.push(id);
  }, [id]);
  return <Text testID={`card-${id}`}>{id}</Text>;
}

/** Three counted cards, odd rule off, on a page this wide. */
const mountedGrid = (width: number) => (
  <ThemeProvider scheme="light">
    <PageLayoutContext.Provider value={pageLayoutFor("wide", width, 40)}>
      <PageGrid oddLastSpans={false}>
        {["A", "B", "C"].map((id) => (
          <Mounted key={id} id={id} />
        ))}
      </PageGrid>
    </PageLayoutContext.Provider>
  </ThemeProvider>
);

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
    expect(viewStyle(screen.getByTestId("page-grid").props.style)).toMatchObject({
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 12,
    });
    // Three cards, odd rule off: the last keeps a cell's width beside an empty share.
    expect(rows()).toEqual([["card-Card 1", "card-Card 2"], ["card-Card 3"]]);
    expect(empties(1)).toBe(1);
  });

  it("on a phone (no wide page) is one column with the page's gap, in order", async () => {
    await draw(pageGridStates.twoAcross, null);
    expect(gridLines()).toEqual([]);
    expect(viewStyle(screen.getByTestId("page-grid").props.style)).toMatchObject({ gap: 16 });
    expect(screen.getAllByTestId(/^card-/).map((c) => stringProp(c, "testID"))).toEqual([
      "card-Card 1",
      "card-Card 2",
      "card-Card 3",
      "card-Card 4",
    ]);
  });

  it("with pairFrom takes two columns on a phone wide enough for them", async () => {
    // 597 less the 40 point gutters is 517; Jest's window reads 200% text, so 258.5 at the normal size.
    await draw({ ...pageGridStates.twoAcross, pairFrom: 258 }, 597);
    expect(rows()).toEqual([
      ["card-Card 1", "card-Card 2"],
      ["card-Card 3", "card-Card 4"],
    ]);
    await draw({ ...pageGridStates.twoAcross, pairFrom: 259 }, 597);
    expect(viewStyle(screen.getByTestId("page-grid").props.style).flexDirection).toBeUndefined();
  });

  it("under 840 a wide page is still one column", async () => {
    await draw(pageGridStates.twoAcross, 839);
    expect(gridLines()).toEqual([]);
  });

  it("from 840 puts two cards in each row, in reading order, rows stretched to one height", async () => {
    await draw(pageGridStates.twoAcross, 840);
    expect(rows()).toEqual([
      ["card-Card 1", "card-Card 2"],
      ["card-Card 3", "card-Card 4"],
    ]);
    expect(viewStyle(screen.getByTestId("page-grid").props.style)).toMatchObject({
      flexDirection: "row",
      flexWrap: "wrap",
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
      ["card-Full width"],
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
    expect(gridLines()).toEqual([]);
    expect(screen.getByTestId("a").props.children).toBe("false 1");
    expect(screen.getByTestId("b").props.children).toBe("false 1");
  });

  it("sizes every cell afresh across 840 and 1024", async () => {
    const { container, rerender } = await render(mountedGrid(600));
    for (const width of [840, 1376]) {
      const before = drawnBoxes(container);
      await rerender(mountedGrid(width));
      expect(staleShares(before, container)).toEqual([]);
    }
  });

  it("keeps every cell's own tree across 840, so what is open or typed in one stays as the tablet turns", async () => {
    mounts.length = 0;
    await render(mountedGrid(839));
    expect(mounts).toEqual(["A", "B", "C"]);
    await screen.rerender(mountedGrid(840));
    expect(rows()).toEqual([["card-A", "card-B"], ["card-C"]]);
    await screen.rerender(mountedGrid(1376));
    await screen.rerender(mountedGrid(600));
    expect(mounts).toEqual(["A", "B", "C"]);
  });
});

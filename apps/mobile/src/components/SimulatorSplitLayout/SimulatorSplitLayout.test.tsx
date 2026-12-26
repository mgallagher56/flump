import { fireEvent, render, screen } from "@testing-library/react-native";
import { useState } from "react";
import { TextInput } from "react-native";
import { stringProp } from "../../testing/hostTree";
import { drawnBoxes, staleShares } from "../../testing/keptShares";
import { viewStyle } from "../../testing/styles";
import { pageLayoutFor, PageLayoutContext, usePageLayout } from "../../theme/pageColumn";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { PageGrid } from "../PageGrid/PageGrid";
import { Text } from "../Text/Text";
import { SimulatorSplitLayout } from "./SimulatorSplitLayout";
import type { SimulatorSplitLayoutProps } from "./SimulatorSplitLayout";
import { simulatorSplitLayoutStates } from "./SimulatorSplitLayout.states";

/** The split on a wide page this wide (the 40 gutter either side), or outside any page (null). */
const tree = (props: SimulatorSplitLayoutProps, width: number | null) => {
  const split = <SimulatorSplitLayout {...props} />;
  return (
    <ThemeProvider scheme="light">
      {width === null ? (
        split
      ) : (
        <PageLayoutContext.Provider value={pageLayoutFor("wide", width, 40)}>
          {split}
        </PageLayoutContext.Provider>
      )}
    </ThemeProvider>
  );
};

const style = (id: string) => viewStyle(screen.getByTestId(id).props.style);

/** The order a screen reader meets the two columns in: the tree's order. */
const order = () =>
  screen.getAllByTestId(/^simulator-split-(controls|results)$/).map((n) => stringProp(n, "testID"));

/** A field holding its own words, as a tool's input does while it is typed in. */
function Field() {
  const [value, setValue] = useState("");
  return <TextInput testID="field" value={value} onChangeText={setValue} />;
}

function Probe() {
  return <Text testID="probe">{String(usePageLayout().wide)}</Text>;
}

describe("SimulatorSplitLayout", () => {
  it("on a phone: the controls then the results in one column, 16 apart", async () => {
    await render(tree(simulatorSplitLayoutStates.split, null));
    expect(style("simulator-split")).toMatchObject({ gap: 16 });
    expect(style("simulator-split").flexDirection).toBeUndefined();
    expect(order()).toEqual(["simulator-split-controls", "simulator-split-results"]);
  });

  it("stays one column on a wide page under 840", async () => {
    await render(tree(simulatorSplitLayoutStates.split, 839));
    expect(style("simulator-split").flexDirection).toBeUndefined();
  });

  it("from 840 on a wide page: the controls in 5 twelfths, the results in 7, controls read first", async () => {
    await render(tree(simulatorSplitLayoutStates.split, 840));
    expect(style("simulator-split")).toMatchObject({
      flexDirection: "row",
      alignItems: "flex-start",
      gap: 24,
    });
    expect(style("simulator-split-controls")).toMatchObject({ flexGrow: 5, width: 0 });
    expect(style("simulator-split-results")).toMatchObject({ flexGrow: 7, width: 0 });
    expect(order()).toEqual(["simulator-split-controls", "simulator-split-results"]);
  });

  it("with controlsSpan 4: 4 and 8 twelfths", async () => {
    await render(tree(simulatorSplitLayoutStates.narrowControls, 1024));
    expect(style("simulator-split-controls")).toMatchObject({ flexGrow: 4 });
    expect(style("simulator-split-results")).toMatchObject({ flexGrow: 8 });
  });

  it("with no results the controls take the whole width", async () => {
    await render(tree(simulatorSplitLayoutStates.controlsOnly, 1024));
    expect(style("simulator-split").flexDirection).toBeUndefined();
    expect(screen.queryByTestId("simulator-split-results")).toBeNull();
  });

  it("lays each column out as a phone page", async () => {
    await render(tree({ controls: <Probe />, results: <Text>Outcome</Text> }, 1024));
    expect(screen.getByTestId("probe").props.children).toBe("false");
  });

  it("with no results the controls keep the page's layout, so a tool inside can split itself", async () => {
    await render(tree({ controls: <Probe /> }, 1024));
    expect(screen.getByTestId("probe").props.children).toBe("true");
    await screen.rerender(tree({ controls: <Probe /> }, 839));
    expect(screen.getByTestId("probe").props.children).toBe("false");
  });

  it("with an empty results slot the controls take the whole width, laid out as a phone page", async () => {
    await render(tree({ controls: <Probe />, results: null }, 1024));
    expect(style("simulator-split").flexDirection).toBeUndefined();
    expect(screen.queryByTestId("simulator-split-results")).toBeNull();
    expect(screen.getByTestId("probe").props.children).toBe("false");
  });

  it("keeps the inputs mounted, words and all, as the results come and go", async () => {
    // A field inside a grid inside the controls: a change of the controls' layout would re-wrap the
    // grid and draw the field afresh, so this holds only if the layout stays put.
    const controls = (
      <PageGrid>
        <Field />
        <Text>Beside the field</Text>
      </PageGrid>
    );
    const at = (results: SimulatorSplitLayoutProps["results"]) => tree({ controls, results }, 1024);
    const { rerender } = await render(at(null));
    const field = screen.getByTestId("field");
    await fireEvent.changeText(field, "2000");
    await rerender(at(<Text>Outcome</Text>));
    expect(style("simulator-split").flexDirection).toBe("row");
    expect(screen.getByTestId("field")).toBe(field);
    expect(screen.getByTestId("field").props.value).toBe("2000");
    await rerender(at(false));
    expect(screen.queryByTestId("simulator-split-results")).toBeNull();
    expect(screen.getByTestId("field")).toBe(field);
    expect(screen.getByTestId("field").props.value).toBe("2000");
  });

  it("with gap 3: 12 apart stacked and down each column, 24 apart side by side", async () => {
    await render(tree(simulatorSplitLayoutStates.closeGap, null));
    expect(style("simulator-split")).toMatchObject({ gap: 12 });
    expect(style("simulator-split-controls")).toMatchObject({ gap: 12 });
    expect(style("simulator-split-results")).toMatchObject({ gap: 12 });
    await screen.rerender(tree(simulatorSplitLayoutStates.closeGap, 840));
    expect(style("simulator-split")).toMatchObject({ flexDirection: "row", gap: 24 });
    expect(style("simulator-split-controls")).toMatchObject({ gap: 12, flexGrow: 5 });
  });

  it("with gap 6: 24 apart stacked and down each column, 24 apart side by side", async () => {
    await render(tree(simulatorSplitLayoutStates.wideGap, null));
    expect(style("simulator-split")).toMatchObject({ gap: 24 });
    expect(style("simulator-split-controls")).toMatchObject({ gap: 24 });
    expect(style("simulator-split-results")).toMatchObject({ gap: 24 });
    await screen.rerender(tree(simulatorSplitLayoutStates.wideGap, 840));
    expect(style("simulator-split")).toMatchObject({ flexDirection: "row", gap: 24 });
    expect(style("simulator-split-results")).toMatchObject({ gap: 24, flexGrow: 7 });
  });

  it("sizes both columns afresh when the tablet turns across 840", async () => {
    const { container, rerender } = await render(tree(simulatorSplitLayoutStates.split, 760));
    const upright = drawnBoxes(container);
    await rerender(tree(simulatorSplitLayoutStates.split, 1024));
    expect(style("simulator-split").flexDirection).toBe("row");
    expect(staleShares(upright, container)).toEqual([]);
  });

  it("keeps the inputs mounted, words and all, when the tablet turns across 840", async () => {
    const props = { controls: <Field />, results: <Text>Outcome</Text> };
    const { rerender } = await render(tree(props, 1024));
    await fireEvent.changeText(screen.getByTestId("field"), "2000");
    await rerender(tree(props, 760));
    expect(style("simulator-split").flexDirection).toBeUndefined();
    expect(screen.getByTestId("field").props.value).toBe("2000");
    await rerender(tree(props, 1024));
    expect(style("simulator-split").flexDirection).toBe("row");
    expect(screen.getByTestId("field").props.value).toBe("2000");
  });

  it("results-first: the outcome above the inputs stacked, the inputs first and left from 840, kept mounted", async () => {
    const props: SimulatorSplitLayoutProps = {
      ...simulatorSplitLayoutStates.resultsFirst,
      controls: <Field />,
    };
    const { rerender } = await render(tree(props, 839));
    expect(order()).toEqual(["simulator-split-results", "simulator-split-controls"]);
    await fireEvent.changeText(screen.getByTestId("field"), "2000");
    await rerender(tree(props, 840));
    expect(style("simulator-split").flexDirection).toBe("row");
    expect(order()).toEqual(["simulator-split-controls", "simulator-split-results"]);
    expect(screen.getByTestId("field").props.value).toBe("2000");
    await rerender(tree(props, 839));
    expect(order()).toEqual(["simulator-split-results", "simulator-split-controls"]);
    // Moved, not drawn afresh: the field's own state still holds the words.
    expect(screen.getByTestId("field").props.value).toBe("2000");
  });
});

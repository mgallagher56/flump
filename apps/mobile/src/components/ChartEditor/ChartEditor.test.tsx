import type { HomeChart } from "@flump/api-contract";
import { HOME_CHARTS } from "@flump/copy/homeCharts";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { useState } from "react";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { HideAmountsContext } from "../../theme/hideAmounts";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { ChartEditor } from "./ChartEditor";
import type { ChartEditorProps } from "./ChartEditor";
import { chartEditorStates as states } from "./ChartEditor.states";

/** Keeps the chart as its sheet does. */
function Held({ chart: first, onEdit, ...props }: ChartEditorProps) {
  const [chart, setChart] = useState(first);
  return (
    <ChartEditor
      {...props}
      chart={chart}
      onEdit={(next) => {
        onEdit(next);
        setChart(next);
      }}
    />
  );
}

/** Draws the editor, and gives the chart as it was last changed. */
async function edit(props: ChartEditorProps): Promise<{ chart: () => HomeChart }> {
  let latest = props.chart;
  await render(
    <ThemeProvider scheme="light">
      <Held
        {...props}
        onEdit={(next) => {
          latest = next;
        }}
      />
    </ThemeProvider>,
  );
  return { chart: () => latest };
}

describe("ChartEditor", () => {
  it("counts what is ticked, by group or by account", async () => {
    const { chart } = await edit(states.line);
    expect(screen.getByRole("checkbox", { name: "Property" })).not.toBeChecked();
    await fireEvent.press(screen.getByRole("checkbox", { name: "Property" }));
    expect(chart().leftOut).toEqual(["mortgages"]);
    expect(screen.queryByTestId("chart-part-loan")).toBeNull();
    await fireEvent.press(screen.getByTestId("chart-editor-single"));
    await fireEvent.press(screen.getByTestId("chart-part-loan"));
    expect(chart().leftOut).toEqual(["mortgages", "loan"]);
    expect(screen.getByTestId("chart-part-debts")).toHaveProp(
      "accessibilityState",
      expect.objectContaining({ checked: "mixed" }),
    );
  });

  it("opens on single accounts where one is already left out", async () => {
    await edit(states.oneAccountOut);
    expect(screen.getByTestId("chart-part-isa")).not.toBeChecked();
  });

  it("another source starts from everything it counts", async () => {
    const { chart } = await edit(states.line);
    await fireEvent.press(screen.getByRole("radio", { name: "Net worth" }));
    expect(chart()).toMatchObject({ source: "netWorth", leftOut: [] });
  });

  it("changes how far back it goes and how it shows, with the preview following", async () => {
    const { chart } = await edit(states.line);
    await fireEvent.press(screen.getByRole("radio", { name: "6 months" }));
    await fireEvent.press(screen.getByRole("radio", { name: "Table" }));
    expect(chart()).toMatchObject({ months: 6, view: "table" });
    expect(screen.getByTestId("chart-editor-preview-table")).toBeOnTheScreen();
  });

  it("offers a width only where two charts can sit side by side", async () => {
    await edit(states.line);
    expect(screen.queryByTestId("chart-editor-width")).toBeNull();
    await screen.unmount();
    const { chart } = await edit(states.onAWidePage);
    await fireEvent.press(screen.getByRole("radio", { name: "Full" }));
    expect(chart().width).toBe("full");
  });

  it("with amounts hidden, no amount shows and nothing is drawn", async () => {
    await render(
      <ThemeProvider scheme="light">
        <HideAmountsContext.Provider value={{ hidden: true }}>
          <ChartEditor {...states.oneAccountOut} />
        </HideAmountsContext.Provider>
      </ThemeProvider>,
    );
    expect(screen.queryAllByText(/£\d/, { includeHiddenElements: true })).toHaveLength(0);
    expect(screen.queryAllByLabelText(/£\d/, { includeHiddenElements: true })).toHaveLength(0);
    expect(screen.getByText(HOME_CHARTS.amountsHidden)).toBeOnTheScreen();
  });

  it("holds at 200% text", async () => {
    await expectHoldsAtDoubleText(<ChartEditor {...states.oneAccountOut} />);
  });
});

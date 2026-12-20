import { render, screen } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { ImportDiffRow } from "./ImportDiffRow";
import type { ImportDiffRowProps } from "./ImportDiffRow";
import { importDiffRowStates } from "./ImportDiffRow.states";

const draw = (props: ImportDiffRowProps) =>
  render(
    <ThemeProvider scheme="light">
      <ImportDiffRow {...props} />
    </ThemeProvider>,
  );

describe("ImportDiffRow", () => {
  it("shows the account, both figures and what happens, and reads as one item with the month", async () => {
    await draw(importDiffRowStates.replaces);
    const row = screen.getByTestId("import-diff-row");
    expect(row.props.accessible).toBe(true);
    expect(row.props.accessibilityLabel).toBe(
      "October 2026, Everyday current account. In the import £1,205. Saved now £1,180. Replaces.",
    );
    expect(screen.getByText("Everyday current account")).toBeOnTheScreen();
    expect(screen.getByText("£1,205")).toBeOnTheScreen();
    expect(screen.getByText("£1,180")).toBeOnTheScreen();
    expect(screen.getByText("Replaces")).toBeOnTheScreen();
  });

  it("says None where nothing is saved yet, and keeps a debt's minus", async () => {
    await draw(importDiffRowStates.newBalance);
    expect(screen.getByText("None")).toBeOnTheScreen();
    await screen.unmount();
    await draw(importDiffRowStates.unchanged);
    expect(screen.getAllByText("-£300")).toHaveLength(2);
  });

  it.each(Object.entries(importDiffRowStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<ImportDiffRow {...props} />);
  });
});

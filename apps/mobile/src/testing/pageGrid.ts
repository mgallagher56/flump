/**
 * Tests only: a `PageGrid`'s lines on a wide page, as its wrapping row lays them out. The grid draws
 * its cells as one wrapping row (so crossing 840 never draws them afresh), with no view per line;
 * this works the lines out from the cells' own styles the way the row wraps them: a cell running
 * the whole line (`width: "100%"`) takes a line of its own, and the others fill lines of
 * `columns`, read from their starting share (`100 / (columns + 1)` percent). Empty shares count as
 * cells. A grid drawn as one column (a phone, or under 840) has no lines.
 */
import { screen } from "@testing-library/react-native";
import { hostElements } from "./hostTree";
import { isStyle, viewStyle } from "./styles";

/** A drawn view, as the queries return it. */
type Node = ReturnType<typeof screen.getByTestId>;

/** The cells of the grid with this test id, line by line; empty on a one-column grid. */
export function gridLines(testID = "page-grid"): Array<Array<Node>> {
  const grid = screen.getByTestId(testID, { includeHiddenElements: true });
  const gridStyle: unknown = grid.props.style;
  if (viewStyle(isStyle(gridStyle) ? gridStyle : null).flexWrap !== "wrap") {
    return [];
  }
  const lines: Array<Array<Node>> = [];
  let line: Array<Node> = [];
  for (const child of grid.children) {
    if (typeof child === "string") {
      continue;
    }
    const raw: unknown = child.props.style;
    const style = viewStyle(isStyle(raw) ? raw : null);
    if (style.width === "100%") {
      if (line.length > 0) {
        lines.push(line);
        line = [];
      }
      lines.push([child]);
      continue;
    }
    const columns = Math.round(100 / Number.parseFloat(String(style.flexBasis))) - 1;
    line.push(child);
    if (line.length === columns) {
      lines.push(line);
      line = [];
    }
  }
  if (line.length > 0) {
    lines.push(line);
  }
  return lines;
}

/** The style a host element draws with. */
function styleOfNode(node: { props: { style?: unknown } }) {
  const raw: unknown = node.props.style;
  return viewStyle(isStyle(raw) ? raw : null);
}

/**
 * The test ids of every `PageGrid` on screen drawn as a wrapping row (a wide page): a wrapping row
 * whose cells start at a share of it (a percentage `flexBasis`) or run its width, as only
 * `PageGrid`'s do. Other wrapping rows (links, chips) are left out.
 */
export function wideGridIds(): Array<string | undefined> {
  return hostElements()
    .filter((node) => {
      if (styleOfNode(node).flexWrap !== "wrap" || node.children.length === 0) {
        return false;
      }
      return node.children.every((child) => {
        if (typeof child === "string") {
          return false;
        }
        const style = styleOfNode(child);
        return (
          style.width === "100%" ||
          (typeof style.flexBasis === "string" && style.flexBasis.endsWith("%"))
        );
      });
    })
    .map((node) => (typeof node.props.testID === "string" ? node.props.testID : undefined));
}

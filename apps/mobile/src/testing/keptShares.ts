import type { screen } from "@testing-library/react-native";
import { isStyle, viewStyle } from "./styles";

type Node = ReturnType<typeof screen.getByTestId>;
type Style = ReturnType<typeof viewStyle>;

interface Box {
  readonly inRow: boolean;
  readonly share: string | number | null;
}

export type DrawnBoxes = ReadonlyMap<Node, Box>;

const isNode = (child: Node | string): child is Node => typeof child !== "string";

const styleOf = (node: Node): Style => {
  const raw: unknown = node.props.style;
  return viewStyle(isStyle(raw) ? raw : null);
};

function shareOf({ flex, flexBasis }: Style): Box["share"] {
  if (typeof flexBasis === "number" || (typeof flexBasis === "string" && flexBasis !== "auto")) {
    return flexBasis;
  }
  return typeof flex === "number" && flex > 0 ? 0 : null;
}

export function drawnBoxes(root: Node): DrawnBoxes {
  const boxes = new Map<Node, Box>();
  const walk = (node: Node) => {
    const inRow = styleOf(node).flexDirection?.startsWith("row") === true;
    for (const child of node.children.filter(isNode)) {
      if (child.type !== "Text") {
        boxes.set(child, { inRow, share: shareOf(styleOf(child)) });
      }
      walk(child);
    }
  };
  walk(root);
  return boxes;
}

export function staleShares(before: DrawnBoxes, root: Node): Array<string> {
  return [...drawnBoxes(root)].flatMap(([node, now]) => {
    const was = before.get(node);
    const isStale =
      was !== undefined &&
      now.inRow &&
      now.share !== null &&
      (typeof now.share === "string" || !was.inRow || was.share !== now.share);
    return isStale
      ? [`${String(node.props.testID ?? node.type)}: ${JSON.stringify(styleOf(node))}`]
      : [];
  });
}

const isLaidOut = (node: Node) => styleOf(node).position !== "absolute";

const grows = ({ flex, flexGrow }: Style) => (flexGrow ?? flex ?? 0) > 0;

const shrinks = ({ flexShrink }: Style) => (flexShrink ?? 0) > 0;

export function rowsThatNeverWrap(root: Node): Array<string> {
  const found: Array<string> = [];
  const walk = (node: Node) => {
    const children = node.children.filter(isNode);
    const { flexDirection, flexWrap } = styleOf(node);
    if (flexDirection?.startsWith("row") === true && flexWrap === "wrap") {
      const boxes = children.filter(isLaidOut).map(styleOf);
      const flexible = boxes.filter((style) => grows(style) || shrinks(style));
      const startsAtNoWidth = (style: Style) =>
        !style.minWidth &&
        (shareOf(style) === 0 || (flexible.length === 1 && grows(style) && shrinks(style)));
      if (boxes.length > 1) {
        found.push(
          ...boxes
            .filter(startsAtNoWidth)
            .map((style) => `${String(node.props.testID ?? node.type)}: ${JSON.stringify(style)}`),
        );
      }
    }
    children.forEach(walk);
  };
  walk(root);
  return found;
}

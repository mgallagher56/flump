import { render } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { Dimensions, StyleSheet } from "react-native";
import type { TextStyle } from "react-native";
import { SHRINK_FLOOR } from "../theme/textStyle";
import { ThemeProvider } from "../theme/ThemeProvider/ThemeProvider";
import { drawnBoxes, rowsThatNeverWrap, staleShares } from "./keptShares";

/** A host node as `screen.toJSON()` returns it. */
interface HostNode {
  type: string;
  props: Record<string, unknown>;
  children: Array<HostNode | string> | null;
}

interface TextNode {
  readonly node: HostNode;
  /** Host nodes from the root down to (not including) the text node. */
  readonly ancestors: ReadonlyArray<HostNode>;
}

function textNodes(tree: unknown): Array<TextNode> {
  const out: Array<TextNode> = [];
  const walk = (node: HostNode | string, ancestors: Array<HostNode>) => {
    if (typeof node === "string") {
      return;
    }
    if (node.type === "Text") {
      out.push({ node, ancestors });
    }
    for (const child of node.children ?? []) {
      walk(child, [...ancestors, node]);
    }
  };
  const roots = Array.isArray(tree) ? tree : tree ? [tree] : [];
  for (const root of roots as Array<HostNode>) {
    walk(root, []);
  }
  return out;
}

const styleOf = (node: HostNode): TextStyle =>
  StyleSheet.flatten(node.props.style as TextStyle) ?? {};

const atScale = (ui: ReactElement, textScale: number) => (
  <ThemeProvider scheme="light" textScale={textScale}>
    {ui}
  </ThemeProvider>
);

async function textAt(
  ui: ReactElement,
  textScale: number,
  ready?: () => Promise<void>,
): Promise<{ view: Awaited<ReturnType<typeof render>>; texts: Array<TextNode> }> {
  const view = await render(atScale(ui, textScale));
  await ready?.();
  return { view, texts: textNodes(view.toJSON()) };
}

async function expectSharesAfterTextSizeChange(
  ui: ReactElement,
  ready?: () => Promise<void>,
): Promise<void> {
  const size = jest
    .spyOn(Dimensions, "get")
    .mockReturnValue({ ...Dimensions.get("window"), fontScale: 1 });
  try {
    const { view } = await textAt(ui, 2, ready);
    for (const textScale of [1, 2]) {
      const before = drawnBoxes(view.container);
      await view.rerender(atScale(ui, textScale));
      expect(staleShares(before, view.container)).toEqual([]);
      expect(rowsThatNeverWrap(view.container)).toEqual([]);
    }
  } finally {
    size.mockRestore();
  }
}

export interface DoubleTextOptions {
  /** The state truncates on purpose (Text's `truncate` or `lineClamp`). */
  readonly truncates?: boolean;
  /**
   * For a screen that loads: awaited after each render, before the tree is read (find what the
   * loaded screen shows, open a drawer).
   */
  readonly ready?: () => Promise<void>;
}

/**
 * The structural half of "renders at 200% text without clipping" (plan 9.4, acceptance 2). Jest has
 * no layout engine, so this checks what would clip on a phone: every text node doubles in size and
 * line height at a text scale of 2; no ancestor of a text node has a fixed height or maximum
 * height; nothing truncates unless the state asks to (a text that shrinks to fit its lines does not); and at the normal scale nothing turns the
 * system text size off or caps it below 200%. How it looks on a real phone is checked by hand.
 */
/**
 * A line limit is clipping unless the text shrinks to fit it instead (a figure kept on one line,
 * `wholeWords`), with a floor of at least SHRINK_FLOOR (0.5), so at 200% text it is never smaller
 * than at the default size. Plain `numberOfLines`, a shrink with no floor and a floor under 0.5 fail.
 */
export function lineLimitHolds(props: {
  numberOfLines?: number;
  adjustsFontSizeToFit?: boolean;
  minimumFontScale?: number;
}): boolean {
  if ((props.numberOfLines ?? 0) === 0) {
    return true;
  }
  return (
    props.adjustsFontSizeToFit === true &&
    typeof props.minimumFontScale === "number" &&
    props.minimumFontScale >= SHRINK_FLOOR
  );
}

export async function expectHoldsAtDoubleText(
  ui: ReactElement,
  { truncates = false, ready }: DoubleTextOptions = {},
): Promise<void> {
  const { texts: normal } = await textAt(ui, 1, ready);
  const { texts: doubled } = await textAt(ui, 2, ready);

  expect(normal.length).toBeGreaterThan(0);
  expect(doubled).toHaveLength(normal.length);

  for (const { node } of normal) {
    expect(node.props.allowFontScaling).not.toBe(false);
    const cap = node.props.maxFontSizeMultiplier;
    if (typeof cap === "number" && cap !== 0) {
      expect(cap).toBeGreaterThanOrEqual(2);
    }
  }

  doubled.forEach(({ node, ancestors }, i) => {
    const before = styleOf((normal[i] as TextNode).node);
    const after = styleOf(node);
    expect(after.fontSize).toBe((before.fontSize as number) * 2);
    if (before.lineHeight !== undefined) {
      expect(after.lineHeight).toBe(before.lineHeight * 2);
    }
    if (!truncates) {
      expect(lineLimitHolds(node.props)).toBe(true);
    }
    for (const ancestor of ancestors) {
      const box = styleOf(ancestor);
      expect({ type: ancestor.type, height: box.height, maxHeight: box.maxHeight }).toEqual({
        type: ancestor.type,
        height: undefined,
        maxHeight: undefined,
      });
    }
  });
  await expectSharesAfterTextSizeChange(ui, ready);
}

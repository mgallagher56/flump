/**
 * Tests only: the rendered host tree as `screen.toJSON()` returns it, and ways to read it without
 * asserting its shape.
 */
import { screen } from "@testing-library/react-native";

/** An element of the rendered host tree. */
export type HostElement = NonNullable<ReturnType<typeof screen.toJSON>>;

/** A child of a host element: another element, or a text string. */
type HostChild = HostElement["children"][number];

/** Anything with host props: a host tree element, or a node a query found. */
export interface HasProps {
  readonly props: HostElement["props"];
}

/** The child as an element (a host tree element or a rendered node); undefined for text or none. */
export function asElement<T extends object>(node: T | string | null | undefined): T | undefined {
  return node === null || node === undefined || typeof node === "string" ? undefined : node;
}

/** The children of the rendered root, each as an element (undefined for a text string). */
export function rootChildren(): Array<HostElement | undefined> {
  return (screen.toJSON()?.children ?? []).map(asElement);
}

/** Every element under `root` (the rendered tree by default), depth first, each before its children. */
export function hostElements(root: HostElement | null = screen.toJSON()): Array<HostElement> {
  const found: Array<HostElement> = [];
  const walk = (node: HostChild) => {
    if (typeof node === "string") {
      return;
    }
    found.push(node);
    for (const child of node.children) {
      walk(child);
    }
  };
  if (root !== null) {
    walk(root);
  }
  return found;
}

/**
 * The `RNSVGPath`s under `root` that draw ink: every path outside a mask. A stamp glyph's solid
 * form keeps its cut-outs (details, holes, a slash's gap) in its mask.
 */
export function inkedPaths(root: HostElement | null = screen.toJSON()): Array<HostElement> {
  const found: Array<HostElement> = [];
  const walk = (node: HostChild) => {
    if (typeof node === "string" || node.type === "RNSVGMask") {
      return;
    }
    if (node.type === "RNSVGPath") {
      found.push(node);
    }
    for (const child of node.children) {
      walk(child);
    }
  };
  if (root !== null) {
    walk(root);
  }
  return found;
}

/** The node's `name` prop when it is a string; undefined otherwise. */
export function stringProp(node: HasProps | undefined, name: string): string | undefined {
  const value: unknown = node?.props[name];
  return typeof value === "string" ? value : undefined;
}

/** The node's `name` prop when it is a number; undefined otherwise. */
export function numberProp(node: HasProps | undefined, name: string): number | undefined {
  const value: unknown = node?.props[name];
  return typeof value === "number" ? value : undefined;
}

function isCallable(value: unknown): value is (...args: ReadonlyArray<unknown>) => void {
  return typeof value === "function";
}

/**
 * The node's `name` prop, to call later as the native side would: for a node that is gone by then,
 * such as a sheet's `onDismiss`, which iOS calls once the closed sheet has left the tree.
 */
export function propHandler(
  node: HasProps | undefined,
  name: string,
): (...args: ReadonlyArray<unknown>) => void {
  const handler: unknown = node?.props[name];
  if (!isCallable(handler)) {
    throw new Error(`expected a ${name} prop to call`);
  }
  return handler;
}

/** Calls the node's `name` prop as the native side would. */
export function callProp(
  node: HasProps | undefined,
  name: string,
  ...args: ReadonlyArray<unknown>
): void {
  propHandler(node, name)(...args);
}

/** A node a query found (`getByTestId` and the like). */
type FoundNode = ReturnType<typeof screen.getByTestId>;

/** The nearest native view holding `node`: the one whose style places it. */
export function hostAbove(node: FoundNode): FoundNode {
  let parent = node.parent;
  while (parent && typeof parent.type !== "string") {
    parent = parent.parent;
  }
  if (!parent) {
    throw new Error("no native view above");
  }
  return parent;
}

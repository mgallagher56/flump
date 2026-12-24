import { screen } from "@testing-library/react-native";

interface SpokenProps {
  accessibilityLabel?: unknown;
  accessibilityHint?: unknown;
  "aria-label"?: unknown;
  accessibilityValue?: { text?: unknown };
}

export function everyString(): Array<string> {
  const found: Array<string> = [];
  const walk = (node: unknown) => {
    if (typeof node === "string") {
      found.push(node);
      return;
    }
    if (!node || typeof node !== "object") {
      return;
    }
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    const { props, children } = node as { props?: SpokenProps; children?: unknown };
    for (const value of [
      props?.accessibilityLabel,
      props?.accessibilityHint,
      props?.["aria-label"],
      props?.accessibilityValue?.text,
    ]) {
      if (typeof value === "string") {
        found.push(value);
      }
    }
    walk(children);
  };
  walk(screen.toJSON());
  return found;
}

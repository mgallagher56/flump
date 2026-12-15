import { createElement } from "react";
import { Card } from "../Card/Card";
import { Text } from "../Text/Text";
import type { SimulatorSplitLayoutProps } from "./SimulatorSplitLayout";

// A .ts file (the native file set), so the elements are made without JSX.
const controls = createElement(
  Card,
  null,
  createElement(Text, { textStyle: "heading.sm" }, "Inputs"),
  createElement(Text, { color: "secondary" }, "The tool's inputs go here."),
);
const results = createElement(
  Card,
  null,
  createElement(Text, { textStyle: "heading.sm" }, "Outcome"),
  createElement(Text, { tabular: true }, "About 2.7 months"),
);

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const simulatorSplitLayoutStates = {
  /** The controls in 5 twelfths, the results in 7. */
  split: { controls, results },
  /** The controls in 4 twelfths, the results in 8. */
  narrowControls: { controls, results, controlsSpan: 4 },
  /** No results yet: the controls take the whole width. */
  controlsOnly: { controls },
  /** A tool whose fields sit 12 apart on a phone (Savings' panels): 12 apart stacked. */
  closeGap: { controls, results, gap: "3" },
  /** A tool whose parts sit 24 apart on a phone (a calculator): 24 apart stacked. */
  wideGap: { controls, results, gap: "6" },
  /** A tool that leads with its outcome on a phone (Mortgage estimates): results above, stacked. */
  resultsFirst: { controls, results, stackedOrder: "results-first" },
} satisfies Record<string, SimulatorSplitLayoutProps>;

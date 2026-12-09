import { createElement } from "react";
import { Text } from "../Text/Text";
import type { InfoTipProps } from "./InfoTip";

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const infoTipStates = {
  closed: {
    term: "Left over each month",
    body: "The income in your budget, minus your bills, living costs and what you put aside for savings each month.",
  },
  open: {
    term: "Left over each month",
    body: "The income in your budget, minus your bills, living costs and what you put aside for savings each month.",
    initiallyOpen: true,
  },
  beside: {
    term: "Left over each month",
    body: "The income in your budget, minus your bills, living costs and what you put aside for savings each month.",
    reachBack: false,
    children: createElement(Text, { textStyle: "label.md" }, "Left over each month"),
  },
  /** Withdrawn (Hide amounts, E12 S18): the label alone, in the same place, with no button. */
  withdrawn: {
    term: "Left over each month",
    body: "The income in your budget, minus your bills, living costs and what you put aside for savings each month.",
    offered: false,
    children: createElement(Text, { textStyle: "label.md" }, "Left over each month"),
  },
} satisfies Record<string, InfoTipProps>;

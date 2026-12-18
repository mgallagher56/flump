import { createElement } from "react";
import { Text } from "../Text/Text";
import type { ScenarioZoneProps } from "./ScenarioZone";

const inputs = createElement(Text, null, "The inputs go here.");
const result = createElement(Text, { tabular: true }, "About 2.7 months");

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const scenarioZoneStates = {
  closed: {
    title: "Estimate a change",
    basis: "Starting from your budget. Breathing room shows once it has essential spending.",
    summary: "Starting from your savings of £8,200 and essentials of £1,615 a month.",
    showLabel: "Show estimate: redundancy pay, a spending cut",
    collapsible: true,
    children: inputs,
    result,
  },
  closedWithIntro: {
    title: "Estimate a change",
    intro: "See how long your money would last with a lump sum or less spending.",
    basis: "Starting from your budget. Breathing room shows once it has essential spending.",
    summary: "Starting from your savings of £8,200 and essentials of £1,615 a month.",
    showLabel: "Show estimate: redundancy pay, a spending cut",
    collapsible: true,
    children: inputs,
    result,
  },
  open: {
    title: "Estimate a change",
    basis: "Starting from your budget. Breathing room shows once it has essential spending.",
    children: inputs,
    result,
  },
  modified: {
    title: "Estimate a change",
    basis: "Starting from your budget. Breathing room shows once it has essential spending.",
    children: inputs,
    result,
    isModified: true,
    onReset: () => undefined,
    announcement: "Breathing room, about 3 months",
  },
} satisfies Record<string, ScenarioZoneProps>;

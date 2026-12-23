import { EMPTY_VIEW } from "../../widgets/figureResting";
import { quickAddProps } from "../../widgets/quickAddContent";
import type { WidgetPreviewProps } from "./WidgetPreview";

const view = { ...EMPTY_VIEW, foot: "Updated 22 Dec", openUrl: "flump://" };

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const widgetPreviewStates = {
  oneFigure: {
    name: "One figure",
    hero: true,
    view: { ...view, title: "Breathing room", value: "About 4.5 months" },
  },
  savingsGoal: {
    name: "Savings goal",
    view: { ...view, title: "Savings goal", value: "£3,200", target: "of £5,000", percent: 64 },
  },
  workTimer: {
    name: "Work timer",
    view: {
      ...view,
      title: "Work timer",
      value: "Since 2:10 PM",
      foot: "Running from 22 Dec",
      button: "Stop",
    },
  },
  overview: {
    name: "Overview",
    view: {
      ...view,
      title: "Net worth",
      value: "£40,000",
      rows: [
        { label: "Breathing room", value: "About 4.5 months" },
        { label: "Next check-in", value: "1 January" },
      ],
      actions: quickAddProps(["logWork", "addExpense"]).actions,
    },
  },
  hidden: {
    name: "One figure",
    hero: true,
    view: { ...view, title: "Net worth", value: "Hidden", foot: "Open Flump to see it" },
  },
} satisfies Record<string, WidgetPreviewProps>;

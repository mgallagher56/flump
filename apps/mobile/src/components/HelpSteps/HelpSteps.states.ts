import type { HelpStepsProps } from "./HelpSteps";

export const helpStepsStates = {
  Default: {
    steps: [
      "Open **Budget** and select **Edit budget**.",
      "Find the category and select its add button, such as **Add to bills**.",
      "Select **Save**, then **Finish editing**.",
    ],
  },
} satisfies Record<string, HelpStepsProps>;

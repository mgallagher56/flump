import type { SetUpPaperProps } from "./SetUpPaper";

export const setUpPaperStates = {
  answers: { paper: "answers", width: 220 },
  figures: { paper: "figures", width: 280 },
  check: { paper: "check", width: 160 },
} satisfies Record<string, SetUpPaperProps>;

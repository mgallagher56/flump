import { AI_SET_UP } from "@flump/copy/aiSetUp";
import type { WaitingLineProps } from "./WaitingLine";

export const waitingLineStates = {
  signIn: { children: AI_SET_UP.connect.waiting("Claude") },
  figures: { children: AI_SET_UP.send.waiting },
} satisfies Record<string, WaitingLineProps>;

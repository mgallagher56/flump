import { SET_UP_START } from "@flump/copy/aiSetUp";
import type { SetUpChoiceCardProps } from "./SetUpChoiceCard";

const onPress = () => undefined;

export const setUpChoiceCardStates = {
  questions: { way: "questions", ...SET_UP_START.questions, onPress },
  file: {
    way: "file",
    chip: SET_UP_START.file.chipPhone,
    title: SET_UP_START.file.title,
    line: SET_UP_START.file.line,
    onPress,
  },
} satisfies Record<string, SetUpChoiceCardProps>;

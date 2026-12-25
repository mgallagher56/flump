import { SET_UP_START } from "@flump/copy/aiSetUp";
import { useMemo } from "react";
import { View } from "react-native";
import { SetUpChoiceCard } from "../../components/SetUpChoiceCard/SetUpChoiceCard";
import { Text } from "../../components/Text/Text";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { createStyles } from "./AiSetUp.styles";
import { StepFrame } from "./StepFrame";
import type { StepPage } from "./StepFrame";

export interface StartChoiceProps {
  page: StepPage;
  onQuestions: () => void;
  onFile: () => void;
}

export function StartChoice({ page, onQuestions, onFile }: StartChoiceProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { title, description, questions, file, note } = SET_UP_START;
  return (
    <StepFrame page={page} title={title} description={description} testID="set-up-start">
      <View style={styles.choices}>
        <SetUpChoiceCard
          way="questions"
          chip={questions.chip}
          title={questions.title}
          line={questions.line}
          testID="set-up-start-questions"
          onPress={onQuestions}
        />
        <SetUpChoiceCard
          way="file"
          chip={file.chipPhone}
          title={file.title}
          line={file.line}
          disabled={page.offline}
          testID="set-up-start-file"
          onPress={onFile}
        />
      </View>
      <Text textStyle="body.sm" color="secondary" style={styles.centred}>
        {note}
      </Text>
    </StepFrame>
  );
}

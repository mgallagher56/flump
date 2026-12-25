import { APP_HELP } from "@flump/copy/help/appSearch";
import { helpTextParts } from "@flump/copy/help/article";
import type { HelpArticle } from "@flump/copy/help/article";
import { useMemo } from "react";
import { View } from "react-native";
import { Button } from "../../components/Button/Button";
import { HelpSteps } from "../../components/HelpSteps/HelpSteps";
import { Screen } from "../../components/Screen/Screen";
import { Text } from "../../components/Text/Text";
import { ToolList } from "../../components/ToolList/ToolList";
import { helpRow } from "../../navigation/helpItems";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { createStyles } from "./HelpAnswer.styles";

export interface HelpAnswerProps {
  article: HelpArticle;
  related: ReadonlyArray<HelpArticle>;
  onOpenPage: (path: string) => void;
  onOpenArticle: (id: string) => void;
  onOpenWebsite?: () => void;
}

export function HelpAnswer({
  article,
  related,
  onOpenPage,
  onOpenArticle,
  onOpenWebsite,
}: HelpAnswerProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { phone, questions = [] } = article;
  return (
    <Screen edges={["right", "bottom", "left"]} testID={`help-answer-${article.id}`}>
      <View style={styles.page}>
        <Text color="secondary" testID="help-answer-short">
          {article.answer}
        </Text>
        {phone ? (
          <>
            <Button
              label={phone.open.label}
              accessibilityRole="link"
              testID="help-answer-open"
              onPress={() => onOpenPage(phone.open.path)}
            />
            <View style={styles.section}>
              <Text accessibilityRole="header" textStyle="heading.md">
                {APP_HELP.steps}
              </Text>
              <HelpSteps steps={phone.steps} />
            </View>
          </>
        ) : null}
        {questions.length > 0 ? (
          <View style={styles.section} testID="help-answer-questions">
            <Text accessibilityRole="header" textStyle="heading.md">
              {APP_HELP.questions}
            </Text>
            {questions.map(({ question, answer }) => (
              <View key={question} style={styles.question}>
                <Text accessibilityRole="header" textStyle="heading.sm">
                  {question}
                </Text>
                <Text>
                  {helpTextParts(answer).map(({ text, strong }) =>
                    strong ? (
                      <Text key={text} style={styles.strong}>
                        {text}
                      </Text>
                    ) : (
                      text
                    ),
                  )}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
        {onOpenWebsite ? (
          <Button
            label={APP_HELP.fullArticle}
            variant="link"
            size="sm"
            accessibilityRole="link"
            style={styles.link}
            testID="help-answer-website"
            onPress={onOpenWebsite}
          />
        ) : null}
        {related.length > 0 ? (
          <View style={styles.section}>
            <Text accessibilityRole="header" textStyle="heading.md">
              {APP_HELP.related}
            </Text>
            <ToolList
              tools={related.map(helpRow)}
              onOpen={onOpenArticle}
              testID="help-answer-related"
            />
          </View>
        ) : null}
      </View>
    </Screen>
  );
}

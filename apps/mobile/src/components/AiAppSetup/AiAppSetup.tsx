import { AI_APP_FORM, AI_APP_SETUP, aiAppGuides } from "@flump/copy/aiAppSetup";
import type { AiAppId } from "@flump/copy/aiAppSetup";
import { AI_CONNECTIONS } from "@flump/copy/connectAi";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { Card } from "../Card/Card";
import { CollapsibleDrawer } from "../CollapsibleDrawer/CollapsibleDrawer";
import { CollapsibleSection } from "../CollapsibleSection/CollapsibleSection";
import { FormField } from "../FormField/FormField";
import { SelectField } from "../SelectField/SelectField";
import { Text } from "../Text/Text";
import { createStyles } from "./AiAppSetup.styles";

export interface AiAppSetupProps {
  /** The address an AI app connects to. */
  serverUrl: string;
  /** The public Connect AI page. */
  guideUrl?: string;
  /** Copies `text`, then says `done`. */
  onCopy: (text: string, done: string) => void;
  onOpenLink: (url: string) => void;
  /** The app chosen at first. */
  initialApp?: AiAppId;
  /** Whether the steps show; the section closes to its heading. */
  open: boolean;
  onOpenChange: (open: boolean) => void;
  testID?: string;
}

/**
 * Step 2 of connecting an AI app (owner, 24 December 2026), as web's `AiAppSetupCard`: the person
 * picks their app and sees its own steps, the address to copy and what goes in each box of its
 * form. Signing in from the app then makes it show in Connected apps, where it is approved.
 */
export function AiAppSetup({
  serverUrl,
  guideUrl,
  onCopy,
  onOpenLink,
  initialApp = "claude",
  open,
  onOpenChange,
  testID = "ai-app-setup",
}: AiAppSetupProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const guides = useMemo(() => aiAppGuides(serverUrl), [serverUrl]);
  const [chosen, setChosen] = useState<AiAppId>(initialApp);
  const guide = guides.find((g) => g.id === chosen);
  const steps = [...(guide?.steps ?? []), { text: AI_APP_SETUP.next, copy: undefined }];
  const help = guide?.help;

  return (
    <View style={styles.section} testID={testID}>
      <CollapsibleSection
        open={open}
        title={`${AI_APP_SETUP.stepLabel(2)}: ${AI_APP_SETUP.title}`}
        description={AI_APP_SETUP.description}
        summary={AI_APP_SETUP.description}
        tile={{ name: "bot", tone: "neutral" }}
        testID="ai-app-setup-section"
        onOpenChange={onOpenChange}
      >
        <Card>
          <FormField label={AI_APP_SETUP.appLabel}>
            <SelectField
              label={AI_APP_SETUP.appLabel}
              options={guides.map((g) => ({ value: g.id, label: g.name }))}
              value={chosen}
              onChange={setChosen}
              testID="ai-app"
            />
          </FormField>

          {guide?.availability ? (
            <Text textStyle="body.sm" color="secondary" testID="ai-app-availability">
              {guide.availability}
            </Text>
          ) : null}

          <View style={styles.steps} testID="ai-app-steps">
            {steps.map((step, index) => (
              <View key={step.text} style={styles.stepRow}>
                <Text tabular color="secondary">
                  {`${index + 1}.`}
                </Text>
                <View style={styles.stepBody}>
                  <Text>{step.text}</Text>
                  {step.copy ? (
                    <CopyText
                      text={step.copy}
                      label={AI_APP_SETUP.copyStep}
                      testID="ai-app-step-copy"
                      onCopy={(text) => onCopy(text, AI_APP_SETUP.stepCopied)}
                    />
                  ) : null}
                </View>
              </View>
            ))}
          </View>

          {guide?.form ? (
            <View style={styles.boxes} testID="ai-app-form">
              <Text accessibilityRole="header" textStyle="label.md">
                {AI_APP_FORM.title}
              </Text>
              <View style={styles.box}>
                <Text textStyle="body.sm" color="secondary">
                  {AI_APP_FORM.addressLabel}
                </Text>
                <CopyText
                  text={serverUrl}
                  label={AI_APP_SETUP.copyAddress}
                  testID="mcp-server-url"
                  onCopy={(text) => onCopy(text, AI_APP_SETUP.addressCopied)}
                />
              </View>
              {AI_APP_FORM.rows.map((row) => (
                <View key={row.term} style={styles.box} accessible>
                  <Text textStyle="body.sm" color="secondary">
                    {row.term}
                  </Text>
                  <Text>{row.value}</Text>
                </View>
              ))}
            </View>
          ) : null}

          {help ? (
            <View style={styles.link}>
              <Button
                label={help.label}
                accessibilityRole="link"
                variant="link"
                size="inline"
                testID="ai-app-help-link"
                onPress={() => onOpenLink(help.href)}
              />
            </View>
          ) : null}
          <Text tabular textStyle="body.sm" color="secondary">
            {AI_APP_SETUP.checked}
          </Text>

          <CollapsibleDrawer
            label={AI_APP_SETUP.problemsTitle}
            openLabel={AI_APP_SETUP.problemsTitle}
            testID="ai-app-problems"
          >
            <Lines lines={AI_APP_SETUP.problems} />
          </CollapsibleDrawer>
          <CollapsibleDrawer
            label={AI_APP_SETUP.factsTitle}
            openLabel={AI_APP_SETUP.factsTitle}
            testID="ai-connection-facts"
          >
            <Lines lines={AI_CONNECTIONS.facts} />
          </CollapsibleDrawer>

          {guideUrl ? (
            <View style={styles.link}>
              <Button
                label={AI_APP_SETUP.guideLink}
                accessibilityRole="link"
                variant="link"
                size="inline"
                testID="mcp-guide-link"
                onPress={() => onOpenLink(guideUrl)}
              />
            </View>
          ) : null}
        </Card>
      </CollapsibleSection>
    </View>
  );
}

/** Text to copy, whole on the page as well, so it can still be selected without a clipboard. */
function CopyText({
  text,
  label,
  onCopy,
  testID,
}: {
  text: string;
  label: string;
  onCopy: (text: string) => void;
  testID: string;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={styles.copy}>
      <Text selectable textStyle="body.sm" style={styles.copyText} testID={testID}>
        {text}
      </Text>
      <Button
        label={AI_APP_SETUP.copy}
        accessibilityLabel={label}
        variant="outline"
        size="sm"
        testID={`${testID}-button`}
        onPress={() => onCopy(text)}
      />
    </View>
  );
}

function Lines({ lines }: { lines: ReadonlyArray<string> }) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={styles.lines}>
      {lines.map((line) => (
        <Text key={line} tabular textStyle="body.sm" color="secondary">
          {line}
        </Text>
      ))}
    </View>
  );
}

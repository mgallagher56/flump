import { reauthConfirmed, typePhraseLabel } from "@flump/copy/accountData";
import { BUSINESS_PERSON_FORM } from "@flump/copy/businessPeople";
import { useMemo } from "react";
import { View } from "react-native";
import { SAVE_NEEDS_CONNECTION } from "../../copy/offline";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { PhraseConfirm } from "../PhraseConfirm/PhraseConfirm";
import { SharingFailureNote } from "../SharingFailureNote/SharingFailureNote";
import { Text } from "../Text/Text";
import { createStyles } from "./BusinessConfirm.styles";

export interface BusinessConfirmProps {
  title: string;
  description: string;
  confirmLabel: string;
  phrase?: string;
  offline?: boolean;
  saving?: boolean;
  error?: string | null;
  signInAgain?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  testID: string;
}

export function BusinessConfirm({
  title,
  description,
  confirmLabel,
  phrase,
  offline = false,
  saving = false,
  error = null,
  signInAgain = false,
  onConfirm,
  onCancel,
  testID,
}: BusinessConfirmProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={styles.base} testID={testID}>
      <Text accessibilityRole="header" textStyle="heading.md">
        {title}
      </Text>
      {offline ? (
        <InlineAlert tone="info" message={SAVE_NEEDS_CONNECTION} testID={`${testID}-offline`} />
      ) : null}
      {signInAgain ? (
        <SharingFailureNote
          failure="signInAgain"
          signedInAgain={reauthConfirmed(confirmLabel)}
          testID={`${testID}-error`}
        />
      ) : error ? (
        <InlineAlert message={error} testID={`${testID}-error`} />
      ) : null}
      <Text>{description}</Text>
      <View style={styles.actions}>
        {phrase ? (
          <PhraseConfirm
            phrase={phrase}
            label={typePhraseLabel(phrase)}
            confirmLabel={confirmLabel}
            pendingLabel={confirmLabel}
            pending={saving}
            disabled={offline}
            onConfirm={onConfirm}
            testID={`${testID}-phrase`}
          />
        ) : (
          <Button
            label={confirmLabel}
            variant="danger"
            pending={saving}
            disabled={offline}
            testID={`${testID}-confirm`}
            onPress={onConfirm}
          />
        )}
        <Button
          label={BUSINESS_PERSON_FORM.cancel}
          variant="ghost"
          disabled={saving}
          testID={`${testID}-cancel`}
          onPress={onCancel}
        />
      </View>
    </View>
  );
}

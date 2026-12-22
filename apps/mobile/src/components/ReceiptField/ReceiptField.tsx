import { RECEIPT } from "@flump/copy/selfAssessment";
import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { ReceiptSourceSheet } from "../ReceiptSourceSheet/ReceiptSourceSheet";
import { Text } from "../Text/Text";
import { createStyles } from "./ReceiptField.styles";
import type { ReceiptDraft } from "./useReceiptDraft";

export interface ReceiptFieldProps {
  /** From `useReceiptDraft`. */
  draft: ReceiptDraft;
  /** "Receipt", or "Receipt (optional)". */
  title: string;
  saving?: boolean;
  offline?: boolean;
  /** Opens the stored receipt's viewer ("View receipt"). */
  onView?: () => void;
  /** Goes under the file: what else can be done with it. */
  children?: ReactNode;
  testID: string;
}

/**
 * The receipt part of a form: add one from the camera, the photos or the files, see its name,
 * replace or remove it, and view the stored one. Nothing in a build without the pickers.
 */
export function ReceiptField({
  draft,
  title,
  saving = false,
  offline = false,
  onView,
  children,
  testID,
}: ReceiptFieldProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [choosing, setChoosing] = useState(false);
  // Losing the connection closes the choice for good: it must not reopen by itself later.
  if (offline && choosing) {
    setChoosing(false);
  }
  const { saved, file, preparing, error } = draft;
  const name = file?.name ?? saved?.name;
  if (!draft.offered) {
    return null;
  }
  return (
    <View style={styles.base} testID={testID}>
      <Text textStyle="label.md" accessibilityRole="header">
        {title}
      </Text>
      <Text color="secondary">{RECEIPT.hint}</Text>
      {name === undefined ? (
        <Button
          label={RECEIPT.add}
          variant="secondary"
          style={styles.link}
          pending={preparing}
          disabled={offline || saving}
          testID={`${testID}-add`}
          onPress={() => setChoosing(true)}
        />
      ) : (
        <View style={styles.actions}>
          <Text testID={`${testID}-name`}>{name}</Text>
          {saved && onView ? (
            <Button
              label={RECEIPT.view}
              variant="secondary"
              style={styles.link}
              // A save that lands closes the form, and would close the receipt with it.
              disabled={saving}
              testID={`${testID}-view`}
              onPress={onView}
            />
          ) : null}
          <Button
            label={RECEIPT.replace}
            variant="secondary"
            style={styles.link}
            pending={preparing}
            disabled={offline || saving}
            testID={`${testID}-replace`}
            onPress={() => setChoosing(true)}
          />
          <Button
            label={RECEIPT.remove}
            variant="dangerSubtle"
            style={styles.link}
            disabled={offline || saving}
            testID={`${testID}-remove`}
            onPress={draft.remove}
          />
        </View>
      )}
      {children}
      <ReceiptSourceSheet
        visible={choosing}
        onClose={() => setChoosing(false)}
        onChoose={(source) => void draft.pick(source)}
        testID={`${testID}-source`}
      />
      {/* Always present, so a screen reader hears its text change (web's output). */}
      <Text color="secondary" accessibilityLiveRegion="polite" testID={`${testID}-status`}>
        {preparing ? RECEIPT.preparing : ""}
      </Text>
      {error ? <InlineAlert message={error} testID={`${testID}-error`} /> : null}
    </View>
  );
}

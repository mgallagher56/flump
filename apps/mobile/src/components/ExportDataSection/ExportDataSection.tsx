import { EXPORT, WEB_EXPORT } from "@flump/copy/accountData";
import { useMemo } from "react";
import { View } from "react-native";
import type { ExportFormat } from "../../data/exportData";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { Text } from "../Text/Text";
import { createStyles } from "./ExportDataSection.styles";

/** Where the last download got to: web's states, with the share sheet in place of a download. */
export type ExportState = "idle" | "pending" | "shared" | "rateLimited" | "failed";

export interface ExportDataSectionProps {
  state: ExportState;
  /** The file last asked for: its button is the one that says it is preparing. */
  format?: ExportFormat;
  /** Offline: the button is disabled (the page says why, once). */
  disabled?: boolean;
  onDownload: (format: ExportFormat) => void;
  /**
   * A quiet compact row under another card (the terms and not-invited screens, A6): a smaller
   * heading, the words closer together and a small button. The words do not change.
   */
  quiet?: boolean;
}

// Read as the section draws: `EXPORT.shared` names the device, set once the app starts.
const MESSAGES: Partial<Record<ExportState, { readonly text: string; tone: "info" | "danger" }>> = {
  shared: {
    get text() {
      return EXPORT.shared;
    },
    tone: "info",
  },
  rateLimited: { text: WEB_EXPORT.rateLimited, tone: "danger" },
  failed: { text: WEB_EXPORT.failed, tone: "danger" },
};

/**
 * "Download your data" (E12 S9): web's section, with one sentence before anything is shared that
 * the file holds all the person's figures and leaves Flump's protection once shared.
 */
export function ExportDataSection({
  state,
  format = "json",
  disabled = false,
  onDownload,
  quiet = false,
}: ExportDataSectionProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const pending = state === "pending" ? format : null;
  const message = MESSAGES[state];
  return (
    <View style={[styles.base, quiet ? styles.quiet : null]}>
      <Text accessibilityRole="header" textStyle={quiet ? "label.md" : "heading.sm"}>
        {WEB_EXPORT.heading}
      </Text>
      <Text color="secondary">{WEB_EXPORT.description}</Text>
      <Text color="secondary">{EXPORT.beforeSharing}</Text>
      <Button
        label={pending === "json" ? WEB_EXPORT.pending : WEB_EXPORT.button}
        variant="outline"
        size={quiet ? "sm" : undefined}
        pending={pending === "json"}
        disabled={disabled || pending === "csv"}
        testID="export-data-button"
        onPress={() => onDownload("json")}
      />
      <Button
        label={pending === "csv" ? WEB_EXPORT.pending : WEB_EXPORT.spreadsheetButton}
        variant="outline"
        size={quiet ? "sm" : undefined}
        pending={pending === "csv"}
        disabled={disabled || pending === "json"}
        testID="export-spreadsheet-button"
        onPress={() => onDownload("csv")}
      />
      {message ? <InlineAlert message={message.text} tone={message.tone} /> : null}
    </View>
  );
}

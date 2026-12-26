import { EXPORT, WEB_EXPORT } from "@flump/copy/accountData";
import { useMemo } from "react";
import type { Ref } from "react";
import { View } from "react-native";
import type { ExportFormat } from "../../data/exportData";
import type { IconName } from "../../navigation/navItems";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Card } from "../Card/Card";
import type { IconTileTone } from "../IconTile/IconTile.styles";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { ListRow } from "../ListRow/ListRow";
import { Text } from "../Text/Text";
import type { TextRef } from "../Text/Text";
import { createStyles } from "./ExportDataSection.styles";

/** Where the last download got to: web's states, with the share sheet in place of a download. */
export type ExportState = "idle" | "pending" | "shared" | "rateLimited" | "failed";

export interface ExportDataSectionProps {
  state: ExportState;
  /** The file last asked for: its row is the one that says it is preparing. */
  format?: ExportFormat;
  /** Offline: the rows are disabled (the page says why, once). */
  disabled?: boolean;
  onDownload: (format: ExportFormat) => void;
  /**
   * The section stands on the screen's bottom edge, as in a sheet, so it grows upwards: what
   * happened is said above the files. Under them it would push them up, and a second tap in the
   * same place would take the other file.
   */
  growsUp?: boolean;
  /** Takes the heading, so a sheet can start a screen reader on it. */
  headingRef?: Ref<TextRef>;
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

const FILES: ReadonlyArray<{
  format: ExportFormat;
  label: string;
  detail: string;
  tile: { name: IconName; tone: IconTileTone };
  testID: string;
}> = [
  {
    format: "csv",
    ...EXPORT.spreadsheet,
    tile: { name: "table-2", tone: "teal" },
    testID: "export-spreadsheet-button",
  },
  {
    format: "json",
    ...EXPORT.everything,
    tile: { name: "braces", tone: "violet" },
    testID: "export-data-button",
  },
];

/**
 * "Download your data" (E12 S9): the two files as rows of one card, after one sentence saying that
 * the file holds all the person's figures and leaves Flump's protection once shared.
 */
export function ExportDataSection({
  state,
  format = "json",
  disabled = false,
  onDownload,
  growsUp = false,
  headingRef,
}: ExportDataSectionProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const pending = state === "pending" ? format : null;
  const said = MESSAGES[state];
  const message = said ? (
    <InlineAlert message={said.text} tone={said.tone} repeatIfCutOff={state === "shared"} />
  ) : null;
  return (
    <View style={styles.base}>
      <Text ref={headingRef} accessibilityRole="header" textStyle="heading.sm">
        {WEB_EXPORT.heading}
      </Text>
      <Text color="secondary">{EXPORT.beforeSharing}</Text>
      {growsUp ? message : null}
      <Card padding="none">
        {FILES.map((file, i) => (
          <View key={file.format} style={i > 0 ? styles.ruled : null}>
            <ListRow
              label={file.label}
              details={[pending === file.format ? WEB_EXPORT.pending : file.detail]}
              tile={file.tile}
              accessibilityRole="button"
              end="download"
              busy={pending === file.format}
              disabled={disabled || (pending !== null && pending !== file.format)}
              testID={file.testID}
              onPress={() => onDownload(file.format)}
            />
          </View>
        ))}
      </Card>
      {growsUp ? null : message}
    </View>
  );
}

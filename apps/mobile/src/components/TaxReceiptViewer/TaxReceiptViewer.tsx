import { RECEIPT, receiptTitle } from "@flump/copy/selfAssessment";
import { useMemo, useState } from "react";
import { ActivityIndicator, Image, View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { Text } from "../Text/Text";
import { createStyles } from "./TaxReceiptViewer.styles";

/** The stored file, being fetched, fetched to `uri`, or not fetched. */
export type TaxReceiptViewerState =
  | { status: "loading" }
  | { status: "ready"; uri: string }
  | { status: "failed" };

export interface TaxReceiptViewerProps {
  /** The record's name, for the title. */
  recordName: string;
  filename: string;
  mimeType: string | null;
  state: TaxReceiptViewerState;
  /** "Open": hands the file to the share sheet. */
  onOpen: () => void;
  opening?: boolean;
  /** What went wrong with the last Open, if anything. */
  openError?: string | null;
  onClose: () => void;
  /** Defaults to "tax-receipt-viewer". */
  testID?: string;
}

/**
 * A stored receipt, as web's `TaxReceiptDialog`: "Receipt for {name}", an image as a preview, a
 * PDF (or an image that cannot be shown) as a file tile, the file's name, "Open" (the phone's share
 * sheet, which offers the apps that read it) and Close. Removing a receipt is done in the record's
 * own form. It fetches nothing itself: the screen downloads the file and deletes it on close.
 */
export function TaxReceiptViewer({
  recordName,
  filename,
  mimeType,
  state,
  onOpen,
  opening = false,
  openError = null,
  onClose,
  testID = "tax-receipt-viewer",
}: TaxReceiptViewerProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const isPdf = mimeType?.includes("pdf") ?? false;
  const uri = state.status === "ready" ? state.uri : null;
  // The file whose preview would not load: a new file gets a fresh try.
  const [failedUri, setFailedUri] = useState<string | null>(null);
  const failed = uri !== null && failedUri === uri;
  const title = receiptTitle(recordName);

  return (
    <View style={styles.base} testID={testID}>
      <Text accessibilityRole="header" textStyle="heading.md">
        {title}
      </Text>
      {state.status === "failed" ? (
        <InlineAlert haptic={false} message={RECEIPT.viewFailed} testID={`${testID}-failed`} />
      ) : (
        <View style={styles.preview}>
          {uri === null ? (
            <ActivityIndicator
              accessibilityLabel={RECEIPT.gettingReceipt}
              color={theme.colors["text.secondary"]}
              testID={`${testID}-loading`}
            />
          ) : isPdf || failed ? (
            <View style={styles.tile} testID={`${testID}-tile`}>
              <Text color="secondary">{isPdf ? RECEIPT.pdfTile : RECEIPT.noPreview}</Text>
            </View>
          ) : (
            <Image
              source={{ uri }}
              accessibilityLabel={title}
              accessibilityIgnoresInvertColors
              resizeMode="contain"
              style={styles.image}
              onError={() => setFailedUri(uri)}
              testID={`${testID}-image`}
            />
          )}
        </View>
      )}
      <Text testID={`${testID}-name`}>{filename}</Text>
      {openError ? <InlineAlert message={openError} testID={`${testID}-open-error`} /> : null}
      <View style={styles.actions}>
        <Button
          label={RECEIPT.open}
          variant="outline"
          pending={opening}
          disabled={uri === null}
          testID={`${testID}-open`}
          onPress={onOpen}
        />
        <Button
          label={RECEIPT.close}
          variant="ghost"
          testID={`${testID}-close`}
          onPress={onClose}
        />
      </View>
    </View>
  );
}

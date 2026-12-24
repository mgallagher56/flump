import { importStatusName } from "@flump/copy/imports";
import type { ImportBatch } from "@flump/finance-engine/imports";
import { useMemo } from "react";
import { Platform, View } from "react-native";
import { LIST, PHONE, statusTone } from "../../copy/imports";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { pressedStyle } from "../Button/Button.styles";
import { Card } from "../Card/Card";
import { DiscardImport } from "../DiscardImport/DiscardImport";
import { Icon } from "../Icon/Icon";
import { Pressable } from "../Pressable/Pressable";
import { StatusBadge } from "../StatusBadge/StatusBadge";
import { Text } from "../Text/Text";
import { createStyles } from "./ImportListRow.styles";

export interface ImportListRowProps {
  /** The date it arrived, as web's list shows it ("20 Dec 2026"). */
  received: string;
  /** What it is about: "Easy saver, December 2026", or "4 work log entries". */
  title: string;
  batch: Pick<ImportBatch, "status" | "discardedAt">;
  /** What it holds or did: "12 monthly balances to review", "5 saved". */
  outcome: string;
  /** For an import still waiting: "This import expires in 3 days." */
  expiry?: string | null;
  onOpen: () => void;
  /** Drops it without saving any of it: only for one still waiting. */
  onDiscard?: () => Promise<void>;
  /** Defaults to "import-row". */
  testID?: string;
}

/**
 * One import in the list, as a row of web's imports table: what it is about, the date it arrived,
 * its status pill, what it holds or did, and for one still waiting how long is left. The row is one link that
 * opens the review (an open import) or what was saved or undone (any other), named by the date and
 * the words a screen reader needs: "Review import received 20 Dec 2026. Ready to review. ...".
 */
export function ImportListRow({
  received,
  title,
  batch,
  outcome,
  expiry = null,
  onOpen,
  onDiscard,
  testID = "import-row",
}: ImportListRowProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const open = batch.status === "staged";
  const name = [
    open ? PHONE.reviewButton(received) : PHONE.viewButton(received),
    title,
    importStatusName(batch),
    outcome,
    expiry,
  ]
    .flatMap((part) => (part === null ? [] : [part.endsWith(".") ? part : `${part}.`]))
    .join(" ");
  return (
    <Card padding="none" variant="glass">
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={name}
        android_ripple={{ color: theme.colors["surface.subtle"] }}
        style={({ pressed }) => [styles.row, pressedStyle(pressed, Platform.OS)]}
        testID={testID}
        onPress={onOpen}
      >
        <View style={styles.words}>
          <Text textStyle="label.md" tabular wholeWords>
            {title}
          </Text>
          <Text textStyle="body.sm" color="secondary" tabular>
            {`${LIST.received} ${received}`}
          </Text>
          <StatusBadge
            label={importStatusName(batch)}
            tone={statusTone(batch)}
            testID={`${testID}-status`}
          />
          <Text>{outcome}</Text>
          {expiry ? (
            <Text textStyle="body.sm" color="secondary">
              {expiry}
            </Text>
          ) : null}
        </View>
        <Icon name="chevron-right" size="sm" />
      </Pressable>
      {onDiscard ? (
        <View style={styles.discard}>
          <DiscardImport onDiscard={onDiscard} name={title} testID={`${testID}-discard`} />
        </View>
      ) : null}
    </Card>
  );
}

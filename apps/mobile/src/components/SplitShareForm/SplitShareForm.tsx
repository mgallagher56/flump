import { SPLIT_PHONE, SPLIT_SHARE as COPY } from "@flump/copy/splitCosts";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { TRY_AGAIN } from "../../copy/auth";
import { SAVE_NEEDS_CONNECTION } from "../../copy/offline";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { Skeleton } from "../Skeleton/Skeleton";
import { Text } from "../Text/Text";
import { createStyles } from "./SplitShareForm.styles";

export interface SplitShareFormProps {
  /** The group's link: null while there is none, and undefined until that is known. */
  link: string | null | undefined;
  /** Whether there is a link could not be read. */
  loadFailed?: boolean;
  /** The connection dropped with the form open: a link already shown can still be passed on. */
  offline?: boolean;
  saving?: boolean;
  error?: string | null;
  onTryAgain: () => void;
  onMake: () => void;
  /** Opens the phone's own share sheet. */
  onSend: (link: string) => void;
  /** Resolves to whether the link is now on the clipboard. */
  onCopy: (link: string) => Promise<boolean>;
  onTurnOff: () => void;
  onClose: () => void;
  /** Defaults to "split-share-form". */
  testID?: string;
}

/** The group's one link, as web's `ShareDialog`: make it, send or copy it, and turn it off. */
export function SplitShareForm({
  link,
  loadFailed = false,
  offline = false,
  saving = false,
  error = null,
  onTryAgain,
  onMake,
  onSend,
  onCopy,
  onTurnOff,
  onClose,
  testID = "split-share-form",
}: SplitShareFormProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [copyFailed, setCopyFailed] = useState(false);

  const copy = async (url: string) => {
    setCopyFailed(false);
    setCopyFailed(!(await onCopy(url)));
  };

  const body = () => {
    if (link) {
      return (
        <>
          <View style={styles.link}>
            <Text textStyle="body.sm" color="secondary">
              {COPY.link}
            </Text>
            <Text selectable textStyle="body.md" testID={`${testID}-link`}>
              {link}
            </Text>
          </View>
          {copyFailed ? (
            <InlineAlert message={COPY.copyFailed} testID={`${testID}-copy-failed`} />
          ) : null}
          <Text textStyle="body.sm" color="secondary">
            {COPY.sendHint}
          </Text>
        </>
      );
    }
    if (link === null || offline) {
      return null;
    }
    return loadFailed ? (
      <InlineAlert message={SPLIT_PHONE.linkError} testID={`${testID}-load-failed`} />
    ) : (
      <Skeleton label={SPLIT_PHONE.loadingLink} lines={1} testID={`${testID}-loading`} />
    );
  };

  return (
    <View style={styles.base} testID={testID}>
      <Text accessibilityRole="header" textStyle="heading.md">
        {COPY.title}
      </Text>
      {offline ? (
        <InlineAlert tone="info" message={SAVE_NEEDS_CONNECTION} testID={`${testID}-offline`} />
      ) : null}
      {error ? <InlineAlert message={error} testID={`${testID}-error`} /> : null}
      <Text>{COPY.description}</Text>
      {body()}
      <View style={styles.actions}>
        {link ? (
          <>
            <Button label={COPY.send} testID={`${testID}-send`} onPress={() => onSend(link)} />
            <Button
              label={COPY.copy}
              variant="secondary"
              testID={`${testID}-copy`}
              onPress={() => void copy(link)}
            />
            <Button
              label={COPY.turnOff}
              variant="dangerSubtle"
              pending={saving}
              disabled={offline}
              testID={`${testID}-turn-off`}
              onPress={onTurnOff}
            />
          </>
        ) : null}
        {link === null ? (
          <Button
            label={COPY.make}
            pending={saving}
            disabled={offline}
            testID={`${testID}-make`}
            onPress={onMake}
          />
        ) : null}
        {link === undefined && loadFailed && !offline ? (
          <Button
            label={TRY_AGAIN}
            variant="secondary"
            testID={`${testID}-try-again`}
            onPress={onTryAgain}
          />
        ) : null}
        <Button
          label={COPY.close}
          variant="ghost"
          disabled={saving}
          testID={`${testID}-close`}
          onPress={onClose}
        />
      </View>
    </View>
  );
}

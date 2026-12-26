import { AI_SET_UP } from "@flump/copy/aiSetUp";
import { RECENT_LOGIN } from "@flump/copy/conflict";
import { CONNECTED_APPS, formatConnectedAppTime } from "@flump/copy/connectAi";
import { useMemo } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { BottomSheet } from "../BottomSheet/BottomSheet";
import { Button } from "../Button/Button";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { TickedPoints } from "../IntroPoints/IntroPoints";
import { SharingFailureNote } from "../SharingFailureNote/SharingFailureNote";
import { Text } from "../Text/Text";
import { createStyles } from "./ApproveAppSheet.styles";

export interface ApproveAppSheetProps {
  visible: boolean;
  app: string;
  signedInAt: string;
  several: boolean;
  approvedBefore: boolean;
  sharedNames: ReadonlyArray<string>;
  sharesDetails: boolean;
  busy: "approve" | "refuse" | null;
  disabled?: boolean;
  error: string | null;
  onApprove: () => void;
  onRefuse: () => void;
  onClose: () => void;
  testID?: string;
}

export function ApproveAppSheet({
  visible,
  app,
  signedInAt,
  several,
  approvedBefore,
  sharedNames,
  sharesDetails,
  busy,
  disabled = false,
  error,
  onApprove,
  onRefuse,
  onClose,
  testID = "approve-app",
}: ApproveAppSheetProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const words = AI_SET_UP.approve;
  const names = sharedNames.join(", ");
  return (
    <BottomSheet
      visible={visible}
      title={words.title(app)}
      tile={{ name: "shield-check", tone: "teal" }}
      onClose={onClose}
      notice={
        error === RECENT_LOGIN ? (
          <SharingFailureNote failure="signInAgain" testID={`${testID}-error`} />
        ) : error ? (
          <InlineAlert message={error} testID={`${testID}-error`} />
        ) : null
      }
      foot={
        <View style={styles.actions}>
          <Button
            label={words.notMe}
            variant="outline"
            pending={busy === "refuse"}
            disabled={disabled || busy === "approve"}
            testID={`${testID}-refuse`}
            onPress={onRefuse}
          />
          <Button
            label={words.approve}
            style={styles.approve}
            pending={busy === "approve"}
            disabled={disabled || busy === "refuse"}
            testID={`${testID}-approve`}
            onPress={onApprove}
          />
        </View>
      }
      testID={testID}
    >
      <Text color="secondary">{words.line(app)}</Text>
      <Text tabular textStyle="body.sm" color="secondary">
        {words.signedIn(formatConnectedAppTime(signedInAt))}
      </Text>
      {several ? (
        <Text textStyle="body.sm" color="secondary">
          {words.several}
        </Text>
      ) : null}
      <View style={styles.points}>
        <TickedPoints
          quiet
          points={[
            {
              lead: words.read,
              rest: sharesDetails ? `${names}. ${CONNECTED_APPS.approveDetails}` : names,
            },
            { lead: words.propose, rest: words.proposeLine },
          ]}
        />
      </View>
      <Text textStyle="body.sm" color="secondary">
        {words.note(app)}
      </Text>
      {approvedBefore ? (
        <Text textStyle="body.sm" color="secondary">
          {words.disconnectsAll(app)}
        </Text>
      ) : null}
    </BottomSheet>
  );
}

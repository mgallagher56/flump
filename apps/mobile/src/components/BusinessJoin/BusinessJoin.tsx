import {
  BUSINESS_JOIN as COPY,
  BUSINESS_JOIN_PASTE,
  BUSINESS_PERSON_FORM,
} from "@flump/copy/businessPeople";
import { useMemo, useRef, useState } from "react";
import { View } from "react-native";
import { SAVE_NEEDS_CONNECTION } from "../../copy/offline";
import type { BusinessInvitationWrites } from "../../data/businessInvitations";
import { useScreenReaderFocus } from "../../device/useScreenReaderFocus";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { FormField } from "../FormField/FormField";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { Text } from "../Text/Text";
import type { TextRef } from "../Text/Text";
import { TextField } from "../TextField/TextField";
import { createStyles } from "./BusinessJoin.styles";

export interface BusinessJoinProps {
  writes: BusinessInvitationWrites;
  offline?: boolean;
  onCancel: () => void;
  testID?: string;
}

function Lead({ children }: { children: string }) {
  const line = useRef<TextRef>(null);
  useScreenReaderFocus(line, true);
  return <Text ref={line}>{children}</Text>;
}

export function BusinessJoin({
  writes,
  offline = false,
  onCancel,
  testID = "business-join",
}: BusinessJoinProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [pasted, setPasted] = useState("");
  const [checked, setChecked] = useState(writes.ready);
  if (writes.ready && writes.ready !== checked) {
    setChecked(writes.ready);
  }
  const { running, problem } = writes;
  const busy = running !== null;
  return (
    <View style={styles.base} testID={testID}>
      <Text accessibilityRole="header" textStyle="heading.md">
        {COPY.title}
      </Text>
      {offline ? (
        <InlineAlert tone="info" message={SAVE_NEEDS_CONNECTION} testID={`${testID}-offline`} />
      ) : null}
      {problem ? <InlineAlert message={problem.message} testID={`${testID}-problem`} /> : null}
      {checked ? (
        <>
          <Lead>{COPY.lead(checked.invitation.business, checked.invitation.ownerName)}</Lead>
          <Text>{COPY.as(checked.invitation.name, checked.invitation.role)}</Text>
          <Text color="secondary">{COPY.shared}</Text>
          <Text color="secondary">{COPY.leave}</Text>
          <Text color="secondary">{COPY.caution}</Text>
        </>
      ) : (
        <>
          <Text color="secondary">{BUSINESS_JOIN_PASTE.line}</Text>
          <FormField label={BUSINESS_JOIN_PASTE.label}>
            <TextField
              value={pasted}
              onChangeText={setPasted}
              accessibilityLabel={BUSINESS_JOIN_PASTE.label}
              autoComplete="off"
              inputMode="url"
              keyboardType="url"
              testID={`${testID}-link`}
            />
          </FormField>
        </>
      )}
      <View style={styles.actions}>
        {checked ? (
          <Button
            label={COPY.accept}
            pending={running === "accept"}
            disabled={offline}
            testID={`${testID}-accept`}
            onPress={() => writes.send({ kind: "accept", token: checked.token })}
          />
        ) : (
          <Button
            label={BUSINESS_JOIN_PASTE.check}
            pending={running === "check"}
            disabled={offline || pasted.trim() === ""}
            testID={`${testID}-check`}
            onPress={() => writes.send({ kind: "check", pasted })}
          />
        )}
        <Button
          label={checked ? COPY.notNow : BUSINESS_PERSON_FORM.cancel}
          variant="ghost"
          disabled={busy}
          testID={`${testID}-cancel`}
          onPress={onCancel}
        />
      </View>
    </View>
  );
}

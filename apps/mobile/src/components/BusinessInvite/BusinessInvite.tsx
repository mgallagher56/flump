import type { BusinessPersonDto } from "@flump/api-contract";
import { reauthConfirmed } from "@flump/copy/accountData";
import { BUSINESS_INVITE as COPY, inviteBusinessPersonTitle } from "@flump/copy/businessPeople";
import { PLUS_FOR_TWO_LINK as LINK } from "@flump/copy/plusForTwo";
import { useMemo } from "react";
import { View } from "react-native";
import { SAVE_NEEDS_CONNECTION } from "../../copy/offline";
import type { BusinessInvitationWrites } from "../../data/businessInvitations";
import { shareWords } from "../../device/shareSheet";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { SharingFailureNote } from "../SharingFailureNote/SharingFailureNote";
import { Text } from "../Text/Text";
import { createStyles } from "./BusinessInvite.styles";

export interface BusinessInviteProps {
  person: BusinessPersonDto;
  writes: BusinessInvitationWrites;
  webAppOrigin: string | null;
  offline?: boolean;
  onClose: () => void;
  testID?: string;
}

export function BusinessInvite({
  person,
  writes,
  webAppOrigin,
  offline = false,
  onClose,
  testID = "business-invite",
}: BusinessInviteProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { invitedUntil } = person;
  const { running, problem } = writes;
  const made = writes.made?.expiresAt === invitedUntil ? writes.made : null;
  const link = made && webAppOrigin ? `${webAppOrigin}/business/join/${made.token}` : null;
  const makeLabel = invitedUntil ? LINK.makeNew : LINK.make;
  return (
    <View style={styles.base} testID={testID}>
      <Text accessibilityRole="header" textStyle="heading.md">
        {inviteBusinessPersonTitle(person.name)}
      </Text>
      {offline ? (
        <InlineAlert tone="info" message={SAVE_NEEDS_CONNECTION} testID={`${testID}-offline`} />
      ) : null}
      {made || invitedUntil ? (
        <Text tabular testID={`${testID}-until`}>
          {made ? LINK.made(made.expiresAt) : LINK.open(invitedUntil ?? "")}
        </Text>
      ) : (
        COPY.intro.map((line) => (
          <Text key={line} color="secondary">
            {line}
          </Text>
        ))
      )}
      {problem?.signInAgain ? (
        <SharingFailureNote
          failure="signInAgain"
          signedInAgain={reauthConfirmed(makeLabel)}
          testID={`${testID}-problem`}
        />
      ) : problem ? (
        <InlineAlert message={problem.message} testID={`${testID}-problem`} />
      ) : null}
      <View style={styles.actions}>
        {link ? (
          <Button
            label={LINK.share}
            testID={`${testID}-share`}
            onPress={() => void shareWords({ message: link })}
          />
        ) : webAppOrigin ? (
          <Button
            label={makeLabel}
            pending={running === "make"}
            disabled={offline || running === "cancel"}
            testID={`${testID}-make`}
            onPress={() => writes.send({ kind: "make", personId: person.id })}
          />
        ) : null}
        {invitedUntil ? (
          <Button
            label={LINK.cancel}
            variant="outline"
            pending={running === "cancel"}
            disabled={offline || running === "make"}
            testID={`${testID}-cancel`}
            onPress={() => writes.send({ kind: "cancel", personId: person.id })}
          />
        ) : null}
        <Button label={COPY.close} variant="ghost" testID={`${testID}-close`} onPress={onClose} />
      </View>
    </View>
  );
}

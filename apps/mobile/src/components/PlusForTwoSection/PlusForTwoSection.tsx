import { PLUS_INVITATION_TTL_DAYS, PLUS_REMOVAL_NOTICE_DAYS } from "@flump/api-contract";
import type { PlusSharingResponse } from "@flump/api-contract";
import {
  PLUS_FOR_TWO,
  PLUS_FOR_TWO_JOIN,
  PLUS_FOR_TWO_LEAVE,
  PLUS_FOR_TWO_LINK,
  PLUS_FOR_TWO_PASTE,
  PLUS_FOR_TWO_REMOVE,
} from "@flump/copy/plusForTwo";
import { useEffect, useMemo, useRef, useState } from "react";
import { View } from "react-native";
import type { PlusSharingWrites } from "../../data/plusSharing";
import { focusScreenReader } from "../../device/focusScreenReader";
import { shareWords } from "../../device/shareSheet";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { Card } from "../Card/Card";
import { ConfirmDialog } from "../ConfirmDialog/ConfirmDialog";
import { FormField } from "../FormField/FormField";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { Text } from "../Text/Text";
import type { TextRef } from "../Text/Text";
import { TextField } from "../TextField/TextField";
import { createStyles } from "./PlusForTwoSection.styles";

export interface PlusForTwoSectionProps {
  /** The person's side of a plan for two, as `GET /plus-sharing` read it. */
  sharing: PlusSharingResponse;
  /** The plan for two is open to this person: links can be made and used. The ways out need not. */
  onSale: boolean;
  writes: PlusSharingWrites;
  /** The website a link opens; null in a build without its address, which makes no links. */
  webAppOrigin: string | null;
  testID?: string;
}

type PartProps = Pick<PlusForTwoSectionProps, "writes"> & { testID: string };

/** The write's own problem, under the control that made it. */
function Problem({ writes, kinds, testID }: PartProps & { kinds: ReadonlyArray<string> }) {
  return writes.problem && kinds.includes(writes.problem.kind) ? (
    <InlineAlert message={writes.problem.message} testID={`${testID}-problem`} />
  ) : null;
}

/** Ends a place, after one check that the press was meant. */
function EndPlace({
  writes,
  kind,
  words,
  message,
  testID,
}: PartProps & {
  kind: "remove" | "leave";
  words: Record<"button" | "title" | "confirm" | "cancel", string>;
  message: string;
}) {
  const [asking, setAsking] = useState(false);
  return (
    <>
      <Button
        label={words.button}
        variant="outline"
        pending={writes.running === kind}
        disabled={writes.running !== null && writes.running !== kind}
        onPress={() => setAsking(true)}
      />
      <Problem writes={writes} kinds={[kind]} testID={testID} />
      <ConfirmDialog
        visible={asking}
        title={words.title}
        message={message}
        confirmLabel={words.confirm}
        cancelLabel={words.cancel}
        onCancel={() => setAsking(false)}
        onConfirm={() => {
          setAsking(false);
          writes.send({ kind });
        }}
      />
    </>
  );
}

/** The payer's link: made here, passed on with the phone's share sheet, and shown to nobody else. */
function LinkPart({
  writes,
  invitation,
  origin,
  testID,
}: PartProps & {
  invitation: PlusSharingResponse["invitation"];
  /** Null: no new link can be made now. */
  origin: string | null;
}) {
  // Shown only while it is still the open one: it can be cancelled, used or replaced elsewhere.
  const made =
    origin !== null && writes.made?.expiresAt === invitation?.expiresAt ? writes.made : null;
  const busy = writes.running !== null;
  const link = made ? `${origin}/plus/join/${made.token}` : null;
  return (
    <>
      <Text textStyle="body.sm" color="secondary" tabular>
        {made
          ? PLUS_FOR_TWO_LINK.made(made.expiresAt)
          : origin === null
            ? PLUS_FOR_TWO.inviteClosed
            : invitation
              ? PLUS_FOR_TWO_LINK.open(invitation.expiresAt)
              : PLUS_FOR_TWO.invite(PLUS_INVITATION_TTL_DAYS)}
      </Text>
      {link ? (
        <Button
          label={PLUS_FOR_TWO_LINK.share}
          // The message only: Android ignores `url`, and iOS would share the link twice.
          onPress={() => void shareWords({ message: link })}
        />
      ) : origin ? (
        <Button
          label={invitation ? PLUS_FOR_TWO_LINK.makeNew : PLUS_FOR_TWO_LINK.make}
          pending={writes.running === "make"}
          disabled={busy && writes.running !== "make"}
          onPress={() => writes.send({ kind: "make" })}
        />
      ) : null}
      {made || invitation ? (
        <Button
          label={PLUS_FOR_TWO_LINK.cancel}
          variant="outline"
          pending={writes.running === "cancel"}
          disabled={busy && writes.running !== "cancel"}
          onPress={() => writes.send({ kind: "cancel" })}
        />
      ) : null}
      <Problem writes={writes} kinds={["make", "cancel"]} testID={testID} />
    </>
  );
}

/** The first line of what joining does. It takes the form's place, so it takes the focus too. */
function Lead() {
  const line = useRef<TextRef>(null);
  useEffect(() => focusScreenReader(line.current), []);
  return <Text ref={line}>{PLUS_FOR_TWO_JOIN.lead}</Text>;
}

/** A link somebody gave the person: pasted, checked, and accepted once they have read what it does. */
function JoinPart({ writes, testID }: PartProps) {
  const [pasted, setPasted] = useState("");
  const { ready } = writes;
  if (ready || writes.running === "accept") {
    return (
      <>
        <Lead />
        <Text color="secondary">{PLUS_FOR_TWO_JOIN.private}</Text>
        <Text color="secondary">{PLUS_FOR_TWO_JOIN.ends(PLUS_REMOVAL_NOTICE_DAYS)}</Text>
        {ready?.hasOwnPlus ? <Text color="secondary">{PLUS_FOR_TWO_JOIN.ownPlus}</Text> : null}
        <Text color="secondary">{PLUS_FOR_TWO_JOIN.caution}</Text>
        <Button
          label={PLUS_FOR_TWO_JOIN.accept}
          pending={writes.running === "accept"}
          onPress={() => {
            if (ready) {
              writes.send({ kind: "accept", token: ready.token });
            }
          }}
        />
      </>
    );
  }
  return (
    <>
      <Text textStyle="body.sm" color="secondary">
        {PLUS_FOR_TWO_PASTE.line}
      </Text>
      <FormField label={PLUS_FOR_TWO_PASTE.label}>
        <TextField
          value={pasted}
          onChangeText={setPasted}
          accessibilityLabel={PLUS_FOR_TWO_PASTE.label}
          autoComplete="off"
          inputMode="url"
          keyboardType="url"
          testID={`${testID}-link`}
        />
      </FormField>
      <Button
        label={PLUS_FOR_TWO_PASTE.check}
        variant="outline"
        pending={writes.running === "check"}
        disabled={pasted.trim() === "" || (writes.running !== null && writes.running !== "check")}
        onPress={() => writes.send({ kind: "check", pasted })}
      />
      <Problem writes={writes} kinds={["check", "accept"]} testID={testID} />
    </>
  );
}

/**
 * Settings' plan for two, under "Your plan", as web's `PlusForTwoSection` and `/plus/join`: the
 * payer's second place (make a link, see that it is taken, take it back), and for the second person
 * that somebody else pays and how to leave, or a place to paste a link they were given. Neither is
 * told who the other is. The ways out show whatever `onSale` says.
 */
export function PlusForTwoSection({
  sharing,
  onSale,
  writes,
  webAppOrigin,
  testID = "plus-for-two",
}: PlusForTwoSectionProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { secondPerson, paidForByOther } = sharing;
  // A place outlives the plan for a while, so somebody can hold one on a plan that has ended.
  const { paysForTwo } = sharing;
  const hasPlaces = paysForTwo || secondPerson !== null;
  const canJoin = onSale && !paysForTwo && !paidForByOther;
  if (!hasPlaces && !paidForByOther && !canJoin) {
    return null;
  }
  return (
    <Card testID={testID}>
      <Text accessibilityRole="header" textStyle="heading.sm">
        {PLUS_FOR_TWO.title}
      </Text>
      {hasPlaces ? (
        <View style={styles.part} testID={`${testID}-payer`}>
          <Text textStyle="body.sm" color="secondary">
            {paysForTwo ? PLUS_FOR_TWO.payerDescription : PLUS_FOR_TWO.endedDescription}
          </Text>
          {secondPerson ? (
            <>
              <Text tabular>
                {secondPerson.endsAt
                  ? PLUS_FOR_TWO.endsForThem(secondPerson.endsAt)
                  : paysForTwo
                    ? PLUS_FOR_TWO.joined(secondPerson.joinedAt)
                    : PLUS_FOR_TWO.ended}
              </Text>
              {secondPerson.endsAt ? null : (
                <EndPlace
                  writes={writes}
                  kind="remove"
                  words={PLUS_FOR_TWO_REMOVE}
                  message={PLUS_FOR_TWO_REMOVE[paysForTwo ? "description" : "endedDescription"](
                    PLUS_REMOVAL_NOTICE_DAYS,
                  )}
                  testID={testID}
                />
              )}
            </>
          ) : (
            <LinkPart
              writes={writes}
              invitation={sharing.invitation}
              origin={onSale ? webAppOrigin : null}
              testID={testID}
            />
          )}
        </View>
      ) : null}
      {paidForByOther ? (
        <View style={styles.part} testID={`${testID}-member`}>
          <Text>{PLUS_FOR_TWO.memberDescription}</Text>
          <Text textStyle="body.sm" color="secondary" tabular>
            {paidForByOther.endsAt
              ? PLUS_FOR_TWO_LEAVE.ends(paidForByOther.endsAt)
              : PLUS_FOR_TWO_LEAVE.line}
          </Text>
          <EndPlace
            writes={writes}
            kind="leave"
            words={PLUS_FOR_TWO_LEAVE}
            message={PLUS_FOR_TWO_LEAVE.description}
            testID={testID}
          />
        </View>
      ) : null}
      {canJoin ? (
        <View style={styles.part} testID={`${testID}-join`}>
          <JoinPart writes={writes} testID={testID} />
        </View>
      ) : null}
    </Card>
  );
}

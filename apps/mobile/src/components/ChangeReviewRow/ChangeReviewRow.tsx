import { REVIEW_TABLE } from "@flump/copy/importReview";
import { invoiceStatusNote, ownNumberNote } from "@flump/copy/imports";
import { isPlainField, paymentDetailFields, reviewCells } from "@flump/finance-engine/imports";
import type { ChangeAction, ChangeRow } from "@flump/finance-engine/imports";
import { useMemo } from "react";
import { View } from "react-native";
import {
  ACTION_HEADING,
  BUSINESS_DETAILS_NOTE,
  CHANGED_BADGE,
  changeReason,
  changeTitle,
  duplicateNote,
  paymentDetailsNote,
  PHONE,
  requiresNote,
  reviewFieldLine,
  usedByNote,
} from "../../copy/imports";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { StatusBadge } from "../StatusBadge/StatusBadge";
import type { StatusBadgeTone } from "../StatusBadge/StatusBadge.styles";
import { Text } from "../Text/Text";
import { TickBox } from "../TickBox/TickBox";
import { createStyles } from "./ChangeReviewRow.styles";

export interface ChangeReviewRowProps {
  row: ChangeRow;
  /** Only a `ready` change can be ticked, so a ticked one that is not ready shows unticked. */
  ticked: boolean;
  onToggle: (ref: string, checked: boolean) => void;
  /** Stopped being ready after a refused commit: marked "Changed since you opened this page". */
  changed?: boolean;
  /** The kinds of the changes in the list that use this one (`usedBy`), for its note. */
  usedByKinds?: ReadonlyArray<string>;
  /** Under the summary it belongs to, set in from the edge. */
  nested?: boolean;
  /** Saving: the tick box takes no press. */
  disabled?: boolean;
  /** Defaults to `change-row-<ref>`. */
  testID?: string;
}

const ACTION_TONE: Record<ChangeAction, StatusBadgeTone> = {
  add: "info",
  edit: "info",
  delete: "warning",
};

/**
 * One staged change of a change set, as a row of web's review: a tick box named by the action and
 * the title ("Delete: Gym"), the notes that apply to it (a possible duplicate, an invoice's
 * own number, an invoice to issue or mark as paid, the business
 * details warning, what looks like bank details, what it needs or what needs it), its date and
 * amount, whatever else it holds, and what will happen to it. An edit says what each value was. A
 * change that cannot be saved (a conflict or a blocked one) is off, with the plain reason as its
 * note. Titles and values are the person's own staged text, drawn as plain text only.
 */
export function ChangeReviewRow({
  row,
  ticked,
  onToggle,
  changed = false,
  usedByKinds,
  nested = false,
  disabled = false,
  testID,
}: ChangeReviewRowProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const id = testID ?? `change-row-${row.ref}`;
  const ready = row.status === "ready";
  const isTicked = ready && ticked;
  const title = changeTitle(row);
  const { date, amount, details } = reviewCells(row);
  const payment = paymentDetailFields(row);
  const notes = [
    row.possibleDuplicate ? duplicateNote(row.kind) : null,
    ownNumberNote(row),
    invoiceStatusNote(row),
    row.confirm === "business_details" ? BUSINESS_DETAILS_NOTE : null,
    payment.length > 0 ? paymentDetailsNote(payment) : null,
    (row.requires ?? []).length > 0 ? requiresNote(row.kind) : null,
    usedByKinds ? usedByNote(usedByKinds) : null,
  ].filter((text) => text !== null);
  // Each note on its own line, so two notes never read as one paragraph.
  const hint = ready ? notes.join("\n") : changeReason(row);
  return (
    <View style={[styles.base, nested ? styles.nested : null]} testID={id}>
      <TickBox
        label={title}
        accessibilityLabel={PHONE.changeTickName(row.action, title)}
        hint={hint === "" ? undefined : hint}
        checked={isTicked}
        disabled={disabled || !ready}
        onChange={(next) => onToggle(row.ref, next)}
        testID={`change-tick-${row.ref}`}
      />
      <View style={styles.under}>
        {date || amount ? (
          <View style={styles.figures}>
            {[date, amount].map((field) =>
              field ? (
                <Text key={field.name} tabular testID={`${id}-field-${field.name}`}>
                  {reviewFieldLine(row, field, !isPlainField(field.name))}
                </Text>
              ) : null,
            )}
          </View>
        ) : null}
        {details.map((field) => (
          <Text
            key={field.name}
            textStyle="body.sm"
            color="secondary"
            tabular
            testID={`${id}-field-${field.name}`}
          >
            {reviewFieldLine(row, field, true)}
          </Text>
        ))}
        <View style={styles.badges}>
          <StatusBadge
            label={
              isTicked
                ? ACTION_HEADING[row.action]
                : ready
                  ? REVIEW_TABLE.skipped
                  : REVIEW_TABLE.cannotSave
            }
            tone={isTicked ? ACTION_TONE[row.action] : "neutral"}
            testID={`${id}-outcome`}
          />
          {changed ? <StatusBadge label={CHANGED_BADGE} testID={`${id}-changed`} /> : null}
        </View>
      </View>
    </View>
  );
}

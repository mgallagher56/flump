import { formatReviewValue, paymentDetailFields } from "@flump/finance-engine/imports";
import type { ChangeField, ChangeRow } from "@flump/finance-engine/imports";
import { useMemo } from "react";
import { View } from "react-native";
import {
  BUSINESS_DETAILS_NOTE,
  CHANGED_BADGE,
  changeReason,
  duplicateNote,
  emptyValueLabel,
  PHONE,
  paymentDetailsNote,
  requiresNote,
  reviewFieldLabel,
  reviewValueLabel,
  UNTITLED,
  usedByNote,
  VALUE_COLUMN,
} from "../../copy/imports";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Card } from "../Card/Card";
import { ReviewFieldRow } from "../ReviewFieldRow/ReviewFieldRow";
import { StatusBadge } from "../StatusBadge/StatusBadge";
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
  /** Saving: the tick box takes no press. */
  disabled?: boolean;
  /** Defaults to `change-row-<ref>`. */
  testID?: string;
}

/** A staged value as web's review shows it: the form's name for a choice, else formatted. */
const shown = (kind: string, field: ChangeField, side: "before" | "after") =>
  reviewValueLabel(kind, field.name, field[side]) ??
  formatReviewValue(field[side], field.format, emptyValueLabel(kind, field.name));

/**
 * One staged change of a change set, as a row of web's review: a tick box named by the action and
 * the title ("Delete: Gym"), the notes that apply to it (a possible duplicate, the business
 * details warning, what looks like bank details, what it needs or what needs it), and its fields,
 * each with what is saved now and what it becomes. A change that cannot be saved (a conflict or a
 * blocked one) is off, with the plain reason as its note. Titles and values are the person's own
 * staged text, drawn as plain text only.
 */
export function ChangeReviewRow({
  row,
  ticked,
  onToggle,
  changed = false,
  usedByKinds,
  disabled = false,
  testID,
}: ChangeReviewRowProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const id = testID ?? `change-row-${row.ref}`;
  const ready = row.status === "ready";
  const title = row.title.trim() === "" ? UNTITLED : row.title;
  const payment = paymentDetailFields(row);
  const notes = [
    row.possibleDuplicate ? duplicateNote(row.kind) : null,
    row.confirm === "business_details" ? BUSINESS_DETAILS_NOTE : null,
    payment.length > 0 ? paymentDetailsNote(payment) : null,
    (row.requires ?? []).length > 0 ? requiresNote(row.kind) : null,
    usedByKinds ? usedByNote(usedByKinds) : null,
  ].filter((text) => text !== null);
  // Each note on its own line, so two notes never read as one paragraph.
  const hint = ready ? notes.join("\n") : changeReason(row);
  const showNow = row.action !== "add";
  const showAfter = row.action !== "delete";
  return (
    <Card variant="glass" testID={id}>
      <View style={styles.base}>
        <TickBox
          label={title}
          accessibilityLabel={PHONE.changeTickName(row.action, title)}
          hint={hint === "" ? undefined : hint}
          checked={ready && ticked}
          disabled={disabled || !ready}
          onChange={(next) => onToggle(row.ref, next)}
          testID={`change-tick-${row.ref}`}
        />
        {changed ? <StatusBadge label={CHANGED_BADGE} testID={`${id}-changed`} /> : null}
        {row.fields.map((field) => (
          <ReviewFieldRow
            key={field.name}
            label={reviewFieldLabel(row.kind, field.name)}
            now={showNow ? shown(row.kind, field, "before") : undefined}
            after={showAfter ? shown(row.kind, field, "after") : undefined}
            afterLabel={row.action === "add" ? VALUE_COLUMN : undefined}
            testID={`${id}-field-${field.name}`}
          />
        ))}
      </View>
    </Card>
  );
}

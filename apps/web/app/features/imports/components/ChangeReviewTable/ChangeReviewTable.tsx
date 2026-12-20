import {
  changeSections,
  formatReviewValue,
  paymentDetailFields,
  usedBy,
} from "@flump/finance-engine/imports";
import type { ChangeAction, ChangeField, ChangeRow } from "@flump/finance-engine/imports";
import { Checkbox, StatusBadge, Table, TBody, Td, THead, Th, Tr, VisuallyHidden } from "@repo/ui";
import { useId, useMemo } from "react";
import type { FC } from "react";
import {
  ACTION_HEADING,
  ACTION_PREFIX,
  AFTER_COLUMN,
  BUSINESS_DETAILS_NOTE,
  CHANGED_BADGE,
  changeReason,
  duplicateNote,
  emptyValueLabel,
  FIELD_COLUMN,
  reviewFieldLabel,
  kindLabel,
  NOW_COLUMN,
  paymentDetailsNote,
  requiresNote,
  usedByNote,
  reviewValueLabel,
  UNTITLED,
  VALUE_COLUMN,
} from "../../importCopy";
import {
  fieldTable,
  groupHeading,
  kindHeading,
  kindSection,
  noteLine,
  root,
  rowHead,
  rowItem,
  rowList,
  valueText,
} from "./ChangeReviewTable.styles";

export interface ChangeReviewTableProps {
  changes: ReadonlyArray<ChangeRow>;
  /** Refs of the ticked changes. Only `ready` changes can be ticked. */
  ticked: ReadonlySet<string>;
  onToggle: (ref: string, checked: boolean) => void;
  /** Refs that stopped being ready after a refused commit, marked as changed. */
  changed?: ReadonlySet<string>;
  disabled?: boolean;
}

const value = (kind: string, f: ChangeField, side: "before" | "after") => (
  <span className={valueText()}>
    {reviewValueLabel(kind, f.name, f[side]) ??
      formatReviewValue(f[side], f.format, emptyValueLabel(kind, f.name))}
  </span>
);

/** The fields of one change: Field and Value for an add, Field, Now and After for an edit. */
const FieldTable: FC<{
  kind: string;
  action: ChangeAction;
  title: string;
  fields: ReadonlyArray<ChangeField>;
}> = ({ kind, action, title, fields }) => {
  if (fields.length === 0) {
    return null;
  }
  const showNow = action !== "add";
  const showAfter = action !== "delete";
  const afterLabel = action === "add" ? VALUE_COLUMN : AFTER_COLUMN;
  return (
    <div className={fieldTable()}>
      <Table caption={`${ACTION_PREFIX[action]} ${title}`} stacked>
        <THead>
          <Tr>
            <Th text>{FIELD_COLUMN}</Th>
            {showNow ? <Th text>{NOW_COLUMN}</Th> : null}
            {showAfter ? <Th text>{afterLabel}</Th> : null}
          </Tr>
        </THead>
        <TBody>
          {fields.map((f) => (
            <Tr key={f.name}>
              <Th scope="row">{reviewFieldLabel(kind, f.name)}</Th>
              {showNow ? <Td label={NOW_COLUMN}>{value(kind, f, "before")}</Td> : null}
              {showAfter ? <Td label={afterLabel}>{value(kind, f, "after")}</Td> : null}
            </Tr>
          ))}
        </TBody>
      </Table>
    </div>
  );
};

/**
 * The staged changes of a change set, by kind, then Add, Edit and Delete. Each change that can be
 * saved has its own tick box; one that cannot is disabled with a plain reason. Titles and values
 * are the user's own staged text, rendered as plain text only.
 */
export const ChangeReviewTable: FC<ChangeReviewTableProps> = ({
  changes,
  ticked,
  onToggle,
  changed,
  disabled = false,
}) => {
  const baseId = useId().replaceAll(":", "");
  const users = useMemo(() => usedBy(changes), [changes]);
  return (
    <div className={root()} data-testid="change-review" id="change-review">
      {changeSections(changes).map((section) => {
        const headingId = `${baseId}-${section.kind}`;
        return (
          <section aria-labelledby={headingId} className={kindSection()} key={section.kind}>
            <h2 className={kindHeading()} id={headingId}>
              {kindLabel(section.kind)}
            </h2>
            {section.groups.map((group) => (
              // A plain block, not a landmark: every kind has its own "Changed" group, so a
              // region named by this heading alone would repeat (axe landmark-unique).
              <div className={kindSection()} key={group.action}>
                <h3 className={groupHeading()} id={`${headingId}-${group.action}`}>
                  {ACTION_HEADING[group.action]}
                </h3>
                <ul className={rowList()}>
                  {group.rows.map((row) => {
                    const ready = row.status === "ready";
                    const title = row.title.trim() === "" ? UNTITLED : row.title;
                    const payment = paymentDetailFields(row);
                    const notes = [
                      row.possibleDuplicate ? duplicateNote(row.kind) : null,
                      row.confirm === "business_details" ? BUSINESS_DETAILS_NOTE : null,
                      payment.length > 0 ? paymentDetailsNote(payment) : null,
                      (row.requires ?? []).length > 0 ? requiresNote(row.kind) : null,
                      users.has(row.ref) ? usedByNote(users.get(row.ref) ?? []) : null,
                    ].filter((text) => text !== null);
                    // Each note on its own line, so two notes never read as one paragraph.
                    const note = ready
                      ? notes.length > 1
                        ? notes.map((text) => (
                            // The trailing space keeps the notes apart in the read-out hint.
                            <span className={noteLine()} key={text}>
                              {`${text} `}
                            </span>
                          ))
                        : notes[0]
                      : changeReason(row);
                    return (
                      <li
                        className={rowItem({ unavailable: !ready })}
                        data-status={row.status}
                        data-testid={`change-row-${row.ref}`}
                        id={`change-row-${row.ref}`}
                        key={row.ref}
                      >
                        <div className={rowHead()}>
                          <Checkbox
                            checked={ready && ticked.has(row.ref)}
                            data-testid={`change-tick-${row.ref}`}
                            disabled={disabled || !ready}
                            hint={note}
                            id={`change-tick-${row.ref}`}
                            label={
                              <>
                                <VisuallyHidden>{`${ACTION_PREFIX[row.action]} `}</VisuallyHidden>
                                {title}
                              </>
                            }
                            onChange={(e) => onToggle(row.ref, e.target.checked)}
                          />
                          {changed?.has(row.ref) ? (
                            <StatusBadge size="sm" variant="neutral">
                              {CHANGED_BADGE}
                            </StatusBadge>
                          ) : null}
                        </div>
                        <FieldTable
                          action={row.action}
                          fields={row.fields}
                          kind={row.kind}
                          title={title}
                        />
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </section>
        );
      })}
    </div>
  );
};

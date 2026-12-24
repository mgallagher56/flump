import { groupDates, groupTitle, REVIEW_TABLE, reviewAmount } from "@flump/copy/importReview";
import { invoiceStatusNote, ownNumberNote } from "@flump/copy/imports";
import {
  formatReviewValue,
  isPlainField,
  paymentDetailFields,
  reviewCells,
  reviewSections,
  tickState,
  usedBy,
} from "@flump/finance-engine/imports";
import type {
  ChangeAction,
  ChangeField,
  ChangeRow,
  ReviewGroup,
} from "@flump/finance-engine/imports";
import {
  Button,
  Checkbox,
  StatusBadge,
  Table,
  TBody,
  Td,
  THead,
  Th,
  Tr,
  VisuallyHidden,
} from "@repo/ui";
import { useMemo, useState } from "react";
import type { FC, ReactNode } from "react";
import {
  ACTION_HEADING,
  ACTION_PREFIX,
  BUSINESS_DETAILS_NOTE,
  CHANGED_BADGE,
  changeReason,
  duplicateNote,
  emptyValueLabel,
  kindLabel,
  paymentDetailsNote,
  requiresNote,
  reviewFieldLabel,
  reviewValueLabel,
  UNTITLED,
  usedByNote,
} from "../../importCopy";
import {
  cell,
  detailList,
  entryBody,
  entryCell,
  kindHead,
  kindHeading,
  kindSection,
  noteLine,
  root,
  showRow,
  under,
  valueStack,
  valueText,
} from "../../reviewTable.styles";

export interface ChangeReviewTableProps {
  changes: ReadonlyArray<ChangeRow>;
  /** Refs of the ticked changes. Only `ready` changes can be ticked. */
  ticked: ReadonlySet<string>;
  onToggle: (ref: string, checked: boolean) => void;
  /** Ticks or unticks several changes at once. */
  onToggleAll: (rows: ReadonlyArray<ChangeRow>, checked: boolean) => void;
  /** Refs that stopped being ready after a refused commit, marked as changed. */
  changed?: ReadonlySet<string>;
  disabled?: boolean;
}

const ACTION_TONE: Record<ChangeAction, "info" | "neutral" | "warning"> = {
  add: "info",
  edit: "info",
  delete: "warning",
};

const titleOf = (row: ChangeRow) => (row.title.trim() === "" ? UNTITLED : row.title);

const textOf = (row: ChangeRow, f: ChangeField, side: "before" | "after") => {
  const value = f[side];
  return typeof value === "number" && f.name === "hours"
    ? reviewAmount(value, f.format)
    : (reviewValueLabel(row.kind, f.name, value) ??
        formatReviewValue(value, f.format, emptyValueLabel(row.kind, f.name)));
};

/** What a field will be, and for a field an edit changes, what it was. */
const shownOf = (row: ChangeRow, f: ChangeField) => {
  const isEdited = row.action === "edit" && (f.before ?? null) !== (f.after ?? null);
  return {
    now: textOf(row, f, row.action === "delete" ? "before" : "after"),
    was: isEdited ? textOf(row, f, "before") : null,
  };
};

const FieldCell: FC<{
  row: ChangeRow;
  field: ChangeField | null;
  label: string;
  isAmount?: boolean;
}> = ({ row, field, label, isAmount = false }) => {
  const shown = field ? shownOf(row, field) : null;
  return (
    <Td className={cell()} label={label} numeric={isAmount}>
      {field && shown ? (
        <span className={valueStack({ side: isAmount ? "end" : "start" })}>
          <span>{shown.now}</span>
          {shown.was === null ? null : (
            <span className={under()}>{REVIEW_TABLE.was(shown.was)}</span>
          )}
          {isPlainField(field.name) ? null : (
            <span className={under()}>{reviewFieldLabel(row.kind, field.name)}</span>
          )}
        </span>
      ) : null}
    </Td>
  );
};

const TickAll: FC<{
  id: string;
  label: ReactNode;
  rows: ReadonlyArray<ChangeRow>;
  ticked: ReadonlySet<string>;
  onToggleAll: ChangeReviewTableProps["onToggleAll"];
  disabled: boolean;
  hint?: ReactNode;
}> = ({ id, label, rows, ticked, onToggleAll, disabled, hint }) => {
  const state = tickState(rows, ticked);
  return state === "nothing" ? null : (
    <Checkbox
      checked={state === "all"}
      data-testid={id}
      disabled={disabled}
      hint={hint}
      id={id}
      indeterminate={state === "some"}
      label={label}
      onChange={() => onToggleAll(rows, state !== "all")}
    />
  );
};

/**
 * The staged changes of a change set, one table for each kind. Plain new records are summarised
 * with their total and dates, every row one press away; every other change is a row of its own with
 * its own tick box, and one that cannot be saved is disabled with a plain reason. Titles and values
 * are the user's own staged text, rendered as plain text only.
 */
export const ChangeReviewTable: FC<ChangeReviewTableProps> = ({
  changes,
  ticked,
  onToggle,
  onToggleAll,
  changed,
  disabled = false,
}) => {
  const users = useMemo(() => usedBy(changes), [changes]);
  const sections = useMemo(() => reviewSections(changes), [changes]);
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());

  const changeRow = (row: ChangeRow, nested = false) => {
    const ready = row.status === "ready";
    const { date, amount, details } = reviewCells(row);
    const payment = paymentDetailFields(row);
    const notes = ready
      ? [
          row.possibleDuplicate ? duplicateNote(row.kind) : null,
          ownNumberNote(row),
          invoiceStatusNote(row),
          row.confirm === "business_details" ? BUSINESS_DETAILS_NOTE : null,
          payment.length > 0 ? paymentDetailsNote(payment) : null,
          (row.requires ?? []).length > 0 ? requiresNote(row.kind) : null,
          users.has(row.ref) ? usedByNote(users.get(row.ref) ?? []) : null,
        ].filter((text) => text !== null)
      : [changeReason(row)];
    const isTicked = ready && ticked.has(row.ref);
    return (
      <Tr
        data-status={row.status}
        data-testid={`change-row-${row.ref}`}
        id={`change-row-${row.ref}`}
        key={row.ref}
      >
        <Td className={entryCell({ nested })} text>
          <div className={entryBody()}>
            <Checkbox
              checked={isTicked}
              data-testid={`change-tick-${row.ref}`}
              disabled={disabled || !ready}
              hint={
                notes.length === 0
                  ? undefined
                  : notes.map((text) => (
                      // The trailing space keeps the notes apart in the read-out hint.
                      <span className={noteLine()} key={text}>
                        {`${text} `}
                      </span>
                    ))
              }
              id={`change-tick-${row.ref}`}
              label={
                <>
                  <VisuallyHidden>{`${ACTION_PREFIX[row.action]} `}</VisuallyHidden>
                  {titleOf(row)}
                </>
              }
              onChange={(e) => onToggle(row.ref, e.target.checked)}
            />
            {details.length > 0 ? (
              <ul className={detailList()}>
                {details.map((f) => {
                  const { now, was } = shownOf(row, f);
                  return (
                    <li className={valueText()} key={f.name}>
                      {`${reviewFieldLabel(row.kind, f.name)}: ${now}${was === null ? "" : `, ${REVIEW_TABLE.was(was)}`}`}
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </div>
        </Td>
        <FieldCell field={date} label={REVIEW_TABLE.date} row={row} />
        <FieldCell isAmount field={amount} label={REVIEW_TABLE.amount} row={row} />
        <Td className={cell()} label={REVIEW_TABLE.outcome}>
          <span className={valueStack()}>
            <StatusBadge size="sm" variant={isTicked ? ACTION_TONE[row.action] : "neutral"}>
              {isTicked
                ? ACTION_HEADING[row.action]
                : ready
                  ? REVIEW_TABLE.skipped
                  : REVIEW_TABLE.cannotSave}
            </StatusBadge>
            {changed?.has(row.ref) ? <span className={under()}>{CHANGED_BADGE}</span> : null}
          </span>
        </Td>
      </Tr>
    );
  };

  const groupRows = (group: ReviewGroup) => {
    const title = groupTitle(group);
    const { largest, rows } = group;
    const isChanged = rows.some((r) => changed?.has(r.ref));
    const isOpen = isChanged || open.has(group.key);
    const state = tickState(rows, ticked);
    const first = group.dates?.first;
    const amounts = rows.map((r) => ({ row: r, cells: reviewCells(r) }));
    const edge = (field: ChangeField | undefined) => {
      const value = amounts.find((a) => a.cells.date === field)?.cells.amount?.after;
      return typeof value === "number" ? reviewAmount(value, group.amountFormat) : "";
    };
    const largestAmount = largest ? reviewCells(largest).amount?.after : null;
    return [
      <Tr
        data-testid={`change-group-${rows[0]?.ref ?? group.key}`}
        id={`change-group-${rows[0]?.ref ?? group.key}`}
        key={group.key}
      >
        <Td className={entryCell()} text>
          <div className={entryBody()}>
            <TickAll
              disabled={disabled}
              hint={
                <>
                  <span className={noteLine()}>{`${REVIEW_TABLE.entries(rows.length)}. `}</span>
                  {group.total !== null && largest && typeof largestAmount === "number" ? (
                    <span className={noteLine()}>
                      {REVIEW_TABLE.largest(
                        titleOf(largest),
                        reviewAmount(largestAmount, group.amountFormat),
                      )}
                    </span>
                  ) : null}
                </>
              }
              id={`change-tick-group-${rows[0]?.ref ?? group.key}`}
              label={title}
              onToggleAll={onToggleAll}
              rows={rows}
              ticked={ticked}
            />
            {isChanged ? null : (
              <div className={showRow()}>
                <Button
                  aria-expanded={isOpen}
                  data-testid={`change-show-group-${rows[0]?.ref ?? group.key}`}
                  id={`change-show-group-${rows[0]?.ref ?? group.key}`}
                  onClick={() =>
                    setOpen((prev) => {
                      const next = new Set(prev);
                      if (!next.delete(group.key)) {
                        next.add(group.key);
                      }
                      return next;
                    })
                  }
                  size="sm"
                  type="button"
                  variant="link"
                >
                  {isOpen ? REVIEW_TABLE.hide(rows.length) : REVIEW_TABLE.show(rows.length)}
                  <VisuallyHidden>{` in ${title}`}</VisuallyHidden>
                </Button>
              </div>
            )}
          </div>
        </Td>
        <Td className={cell()} label={REVIEW_TABLE.date}>
          {groupDates(group)}
        </Td>
        <Td className={cell()} label={REVIEW_TABLE.amount} numeric>
          <span className={valueStack({ side: "end" })}>
            {group.total === null ? (
              <span>{`${edge(first)} to ${edge(group.dates?.last)}`}</span>
            ) : (
              <>
                <span>{reviewAmount(group.total, group.amountFormat)}</span>
                <span className={under()}>{REVIEW_TABLE.inTotal}</span>
              </>
            )}
          </span>
        </Td>
        <Td className={cell()} label={REVIEW_TABLE.outcome}>
          <span className={valueStack()}>
            <StatusBadge size="sm" variant={state === "none" ? "neutral" : "info"}>
              {state === "none" ? REVIEW_TABLE.skipped : ACTION_HEADING.add}
            </StatusBadge>
            {state === "some" ? (
              <span className={under()}>
                {`${rows.filter((r) => ticked.has(r.ref)).length} of ${rows.length}`}
              </span>
            ) : null}
          </span>
        </Td>
      </Tr>,
      ...(isOpen ? rows.map((row) => changeRow(row, true)) : []),
    ];
  };

  return (
    <div className={root()} data-testid="change-review" id="change-review">
      {changes.length > 1 ? (
        <TickAll
          disabled={disabled}
          id="change-tick-everything"
          label={REVIEW_TABLE.tickEverything}
          onToggleAll={onToggleAll}
          rows={changes}
          ticked={ticked}
        />
      ) : null}
      {sections.map((section) => {
        const label = kindLabel(section.kind);
        return (
          <div className={kindSection()} key={section.kind}>
            <div className={kindHead()}>
              <h2 className={kindHeading()}>{label}</h2>
              {sections.length > 1 && section.rows.length > 1 ? (
                <TickAll
                  disabled={disabled}
                  id={`change-tick-kind-${section.kind}`}
                  label={
                    <>
                      {REVIEW_TABLE.tickAll}
                      <VisuallyHidden>{` in ${label}`}</VisuallyHidden>
                    </>
                  }
                  onToggleAll={onToggleAll}
                  rows={section.rows}
                  ticked={ticked}
                />
              ) : null}
            </div>
            <Table caption={label} stacked>
              <THead>
                <Tr>
                  <Th text>{REVIEW_TABLE.entry}</Th>
                  <Th>{REVIEW_TABLE.date}</Th>
                  <Th numeric>{REVIEW_TABLE.amount}</Th>
                  <Th text>{REVIEW_TABLE.outcome}</Th>
                </Tr>
              </THead>
              <TBody>
                {section.groups.flatMap(groupRows)}
                {section.single.map((row) => changeRow(row))}
              </TBody>
            </Table>
          </div>
        );
      })}
    </div>
  );
};

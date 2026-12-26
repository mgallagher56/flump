import { accountCountsLine, IMPORT_ACCOUNTS, REVIEW_TABLE } from "@flump/copy/importReview";
import { listedInFile, newAccountDetailsLine } from "@flump/copy/imports";
import {
  accountTickState,
  balancesByAccount,
  importPlan,
  isRowSaved,
  propertyNameOf,
  takenAccountIds,
  toggleAccount,
  toggleRows,
  typedName,
} from "@flump/finance-engine/imports";
import type {
  AccountMap,
  AccountRows,
  ExistingAccount,
  ImportChoices,
  ImportPreview,
  PreviewRow,
} from "@flump/finance-engine/imports";
import {
  Button,
  Checkbox,
  FormField,
  Select,
  StatusBadge,
  Table,
  TBody,
  Td,
  TextInput,
  THead,
  Th,
  Tr,
  VisuallyHidden,
} from "@repo/ui";
import { useState } from "react";
import type { FC } from "react";
import { formatMonth } from "~/features/snapshot/snapshotModel";
import { useFormatCurrency } from "~/hooks/useFormatCurrency";
import { NEW_ACCOUNT_OPTION, rowStatusLabel } from "../../importCopy";
import { cell, entryBody, entryCell, noteLine, under, valueStack } from "../../reviewTable.styles";
import {
  buttons,
  fields,
  heading,
  help,
  plainName,
  plainNotes,
  section,
} from "./AccountsReviewTable.styles";

const NEW = "__new__";
const MAX_ACCOUNT_NAME = 100;

export interface AccountsReviewTableProps {
  preview: ImportPreview;
  existing: ReadonlyArray<ExistingAccount>;
  map: AccountMap;
  /** An existing account's id, or null for a new account. */
  onMatch: (ref: string, accountId: string | null) => void;
  choices: ImportChoices;
  onChoices: (choices: ImportChoices) => void;
  disabled?: boolean;
  /** Kept apart from `disabled`, so the select in use keeps the focus while its match is read. */
  isMatchDisabled?: boolean;
}

const toggled = (set: ReadonlySet<string>, key: string) => {
  const next = new Set(set);
  if (!next.delete(key)) {
    next.add(key);
  }
  return next;
};

/**
 * The accounts of an import, one row each: what it is, the months and figures it brings and where
 * it goes. Every month is one press away with its own tick. The account to match to is shown at
 * once when the person already has one of the same type, since a new one would then count twice.
 */
export const AccountsReviewTable: FC<AccountsReviewTableProps> = ({
  preview,
  existing,
  map,
  onMatch,
  choices,
  onChoices,
  disabled = false,
  isMatchDisabled = disabled,
}) => {
  const { formatCurrency } = useFormatCurrency();
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const [editing, setEditing] = useState<ReadonlySet<string>>(new Set());
  const { accounts, rows } = preview;
  const created = importPlan(preview, map, choices).accounts;

  const monthRow = (row: PreviewRow, name: string) => {
    const isSaved = isRowSaved(row, choices);
    return (
      <Tr data-testid={`import-month-${row.key}`} id={`import-month-${row.key}`} key={row.key}>
        <Td className={entryCell({ nested: true })} text>
          <div className={entryBody()}>
            <Checkbox
              checked={isSaved}
              data-testid={`import-row-${row.key}`}
              disabled={disabled || row.status === "unchanged"}
              id={`import-row-${row.key}`}
              label={
                <>
                  {name}
                  <VisuallyHidden>{`, ${formatMonth(row.month)}`}</VisuallyHidden>
                </>
              }
              onChange={(e) => onChoices(toggleRows(rows, choices, [row.key], e.target.checked))}
            />
          </div>
        </Td>
        <Td className={cell()} label={REVIEW_TABLE.months}>
          {formatMonth(row.month)}
        </Td>
        <Td className={cell()} label={IMPORT_ACCOUNTS.balance} numeric>
          <span className={valueStack({ side: "end" })}>
            <span>{formatCurrency(row.value)}</span>
            {row.status === "overwrite" && row.prior != null ? (
              <span className={under()}>{REVIEW_TABLE.was(formatCurrency(row.prior))}</span>
            ) : null}
          </span>
        </Td>
        <Td className={cell()} label={REVIEW_TABLE.outcome}>
          <StatusBadge size="sm" variant={isSaved ? "info" : "neutral"}>
            {isSaved || row.status === "unchanged" ? rowStatusLabel(row) : REVIEW_TABLE.skipped}
          </StatusBadge>
        </Td>
      </Tr>
    );
  };

  const accountRows = ({ account, rows: own, first, last }: AccountRows) => {
    const { ref } = account;
    const matchedId = map[ref] ?? null;
    const isNew = matchedId === null;
    const name = (isNew ? typedName(choices, ref) : "") || account.name;
    const state = accountTickState(rows, account, isNew, choices);
    const isLeft = choices.leftAccounts.has(ref);
    const isOpen = open.has(ref);
    const isEditing = editing.has(ref);
    const taken = takenAccountIds(map, ref);
    const options = existing.filter((e) => !taken.has(e.id));
    const needsMatch = !isNew || options.some((e) => e.type === account.type);
    const details = isNew
      ? newAccountDetailsLine(
          account.type,
          account.details,
          propertyNameOf(account, accounts, { map, choices, existing }),
        )
      : null;
    const counts = accountCountsLine(importPlan({ accounts: [account], rows: own }, map, choices));
    const notes = (
      <>
        <span className={noteLine()}>{`${listedInFile(account.type)}. `}</span>
        {matchedId !== null && matchedId === account.suggestedAccountId ? (
          <span className={noteLine()}>{`${IMPORT_ACCOUNTS.matched}. `}</span>
        ) : null}
        {details ? (
          <span
            className={noteLine()}
            data-testid={`import-details-${ref}`}
            id={`import-details-${ref}`}
          >{`${details}. `}</span>
        ) : null}
      </>
    );
    return [
      <Tr data-testid={`import-account-${ref}`} id={`import-account-${ref}`} key={ref}>
        <Td className={entryCell()} text>
          <div className={entryBody()}>
            {state === "nothing" ? (
              <>
                <div className={plainName()}>{name}</div>
                <p className={plainNotes()}>{notes}</p>
              </>
            ) : (
              <Checkbox
                checked={state === "all"}
                data-testid={`import-tick-account-${ref}`}
                disabled={disabled}
                hint={notes}
                id={`import-tick-account-${ref}`}
                indeterminate={state === "some"}
                label={name}
                onChange={() => onChoices(toggleAccount(rows, choices, ref, state !== "all"))}
              />
            )}
            {needsMatch || (isEditing && !isLeft) ? (
              <div className={fields()}>
                {isEditing && isNew ? (
                  <FormField id={`import-name-${ref}`} label={IMPORT_ACCOUNTS.name}>
                    {(field) => (
                      <TextInput
                        aria-describedby={field.describedBy}
                        data-testid={`import-name-${ref}`}
                        disabled={disabled}
                        id={field.id}
                        maxLength={MAX_ACCOUNT_NAME}
                        onChange={(e) =>
                          onChoices({
                            ...choices,
                            names: { ...choices.names, [ref]: e.target.value },
                          })
                        }
                        value={
                          Object.hasOwn(choices.names, ref) ? choices.names[ref] : account.name
                        }
                      />
                    )}
                  </FormField>
                ) : null}
                <FormField id={`import-map-${ref}`} label={IMPORT_ACCOUNTS.destination(name)}>
                  {(field) => (
                    <Select
                      aria-describedby={field.describedBy}
                      data-testid={`import-map-${ref}`}
                      disabled={isMatchDisabled}
                      id={field.id}
                      onChange={(e) => onMatch(ref, e.target.value === NEW ? null : e.target.value)}
                      options={[
                        { value: NEW, label: NEW_ACCOUNT_OPTION },
                        ...options.map((e) => ({ value: e.id, label: `${e.name} (${e.type})` })),
                      ]}
                      value={matchedId ?? NEW}
                    />
                  )}
                </FormField>
              </div>
            ) : null}
            <div className={buttons()}>
              {own.length > 0 ? (
                <Button
                  aria-expanded={isOpen}
                  data-testid={`import-show-${ref}`}
                  id={`import-show-${ref}`}
                  onClick={() => setOpen(toggled(open, ref))}
                  size="sm"
                  type="button"
                  variant="link"
                >
                  {isOpen ? REVIEW_TABLE.hide(own.length) : REVIEW_TABLE.show(own.length)}
                  <VisuallyHidden>{` in ${name}`}</VisuallyHidden>
                </Button>
              ) : null}
              {isNew && !isLeft ? (
                <Button
                  aria-expanded={isEditing}
                  data-testid={`import-edit-${ref}`}
                  id={`import-edit-${ref}`}
                  onClick={() => setEditing(toggled(editing, ref))}
                  size="sm"
                  type="button"
                  variant="link"
                >
                  {isEditing
                    ? IMPORT_ACCOUNTS.done
                    : needsMatch || options.length === 0
                      ? IMPORT_ACCOUNTS.rename
                      : IMPORT_ACCOUNTS.change}
                  <VisuallyHidden>{` ${name}`}</VisuallyHidden>
                </Button>
              ) : null}
            </div>
          </div>
        </Td>
        <Td className={cell()} label={REVIEW_TABLE.months}>
          {first && last
            ? first.month === last.month
              ? formatMonth(first.month)
              : `${formatMonth(first.month)} to ${formatMonth(last.month)}`
            : IMPORT_ACCOUNTS.noMonths}
        </Td>
        <Td className={cell()} label={IMPORT_ACCOUNTS.balance} numeric>
          {first && last
            ? own.length === 1
              ? formatCurrency(last.value)
              : `${formatCurrency(first.value)} to ${formatCurrency(last.value)}`
            : null}
        </Td>
        <Td className={cell()} label={REVIEW_TABLE.outcome}>
          <span className={valueStack()}>
            <StatusBadge size="sm" variant={isLeft ? "neutral" : "info"}>
              {isLeft
                ? REVIEW_TABLE.skipped
                : isNew
                  ? IMPORT_ACCOUNTS.newAccount
                  : IMPORT_ACCOUNTS.existingAccount}
            </StatusBadge>
            {counts && !isLeft ? <span className={under()}>{counts}</span> : null}
          </span>
        </Td>
      </Tr>,
      ...(isOpen ? own.map((row) => monthRow(row, name)) : []),
    ];
  };

  return (
    <div className={section()} data-testid="import-accounts" id="import-accounts">
      <h2 className={heading()}>{IMPORT_ACCOUNTS.heading}</h2>
      <p className={help()}>
        {created > 0 ? `${IMPORT_ACCOUNTS.willCreate(created)} ` : null}
        {IMPORT_ACCOUNTS.help}
      </p>
      <Table caption={IMPORT_ACCOUNTS.heading} stacked>
        <THead>
          <Tr>
            <Th text>{REVIEW_TABLE.account}</Th>
            <Th>{REVIEW_TABLE.months}</Th>
            <Th numeric>{IMPORT_ACCOUNTS.balance}</Th>
            <Th text>{REVIEW_TABLE.outcome}</Th>
          </Tr>
        </THead>
        <TBody>{balancesByAccount(accounts, rows).flatMap(accountRows)}</TBody>
      </Table>
    </div>
  );
};

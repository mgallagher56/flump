import {
  amountIn,
  COPY_CHANGES,
  COPY_SOURCE_OPTIONS,
  COPY_TAX_YEAR,
  copyRecordName,
  endEarlierRecords,
  newAmountFor,
  newNameFor,
  nothingToCopy,
} from "@flump/copy/taxYearTools";
import {
  copiedAmountAt,
  copyTaxYearCandidates,
  copyTaxYearOptions,
  copyTaxYearRequest,
  copyTaxYearRows,
  getCurrentUKTaxYear,
  getPreviousTaxYear,
  rememberedAddKey,
  recordGroup,
} from "@flump/finance-engine";
import type { CopyTaxYearRow, TaxRecord, TaxSource } from "@flump/finance-engine";
import { Copy } from "@flump/icons/web";
import {
  Button,
  Checkbox,
  CurrencyInput,
  controlProps,
  Dialog,
  FormActions,
  InlineAlert,
  FormField,
  Icon,
  Select,
  StatusBadge,
  Switch,
  TextInput,
  Th,
  useFollowed,
  useTableSort,
  VisuallyHidden,
  useWhenChanged,
} from "@repo/ui";
import { ArrowRight } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import type { FC } from "react";
import { useFetcher } from "react-router";
import { useFetcherOutcome } from "~/features/feedback/hooks/useFetcherOutcome";
import { useAlertInView } from "~/hooks/useAlertInView";
import { useFormatCurrency } from "~/hooks/useFormatCurrency";
import { isSavedEarlier } from "~/services/not-saved";
import { newRequestId } from "~/utils/newRequestId";
import { oneOf } from "~/utils/optionValue";
import { FREQUENCY_LABEL, RECORD_GROUP_LABEL } from "../../tax-labels";
import * as s from "./CopyTaxYearModal.styles";

const SECTION_FILTERS = COPY_SOURCE_OPTIONS.map((o) => o.value);

const SOURCE_TONE = {
  rental: "warning",
  "self-employed": "positive",
  savings: "neutral",
  paye: "info",
} as const;

const copyKey = rememberedAddKey();

export interface CopyTaxYearModalProps {
  open: boolean;
  onClose: () => void;
  records: Array<TaxRecord>;
  initialSourceSection?: TaxSource | "all";
  initialSourceYear?: string;
  initialTargetYear?: string;
  availableYears: Array<string>;
}

export const CopyTaxYearModal: FC<CopyTaxYearModalProps> = ({
  open,
  onClose,
  records,
  initialSourceSection = "all",
  initialSourceYear,
  initialTargetYear,
  availableYears,
}) => {
  const fetcher = useFetcher();
  const { formatCurrencyDecimal } = useFormatCurrency();

  // Selected years
  const currentTaxYear = getCurrentUKTaxYear();
  const defaultTarget = initialTargetYear || availableYears.at(-1) || currentTaxYear;
  const defaultSource = initialSourceYear || getPreviousTaxYear(defaultTarget);

  const [sourceYear, setSourceYear] = useState<string>(defaultSource);
  const [targetYear, setTargetYear] = useState<string>(defaultTarget);
  const [sectionFilter, setSectionFilter] = useState<TaxSource | "all">(initialSourceSection);
  const [recurringOnly, setRecurringOnly] = useState<boolean>(true);
  const copiesForward = targetYear > sourceYear;
  const [capPreviousOpenEnded, setCapPreviousOpenEnded] = useState<boolean>(true);

  // Sync initial props when opened
  const asked = [open, initialTargetYear, initialSourceYear, initialSourceSection].join(" ");
  useWhenChanged(asked, () => {
    if (open) {
      if (initialTargetYear) {
        setTargetYear(initialTargetYear);
      }
      if (initialSourceYear) {
        setSourceYear(initialSourceYear);
      } else if (initialTargetYear) {
        setSourceYear(getPreviousTaxYear(initialTargetYear));
      }
      if (initialSourceSection) {
        setSectionFilter(initialSourceSection);
      }
    }
  });

  // Records from the source year that match the choices. Salary records are never copied: the
  // salary comes from the profile, so they are counted only to say they were left out. A record
  // whose category no list holds (saved before categories were checked) would be refused, so it
  // is left out too and the person is told to edit it.
  const {
    records: candidateRecords,
    skippedSalaryCount,
    skippedUnlistedCount,
  } = useMemo(
    () =>
      copyTaxYearCandidates(records, {
        sourceYear,
        targetYear,
        source: sectionFilter,
        regularOnly: recurringOnly,
      }),
    [records, sourceYear, targetYear, sectionFilter, recurringOnly],
  );

  // Editable row state map: recordId -> its new name and amount
  const freshRows = useMemo(
    () => copyTaxYearRows(candidateRecords, sourceYear, targetYear),
    [candidateRecords, sourceYear, targetYear],
  );
  const [rowStates, setRowStates] = useFollowed<Record<string, CopyTaxYearRow>>(freshRows);

  // Adjust all selected items by percentage
  const handleApplyPercentage = (pct: number) => {
    setRowStates((prev) => {
      const next = { ...prev };
      for (const record of candidateRecords) {
        const row = next[record.id];
        if (row?.selected) {
          next[record.id] = { ...row, amount: copiedAmountAt(record, pct) };
        }
      }
      return next;
    });
  };

  const allSelected =
    candidateRecords.length > 0 && candidateRecords.every((r) => rowStates[r.id]?.selected);
  const someSelected = candidateRecords.some((r) => rowStates[r.id]?.selected);

  const toggleSelectAll = () => {
    const nextVal = !allSelected;
    setRowStates((prev) => {
      const next = { ...prev };
      for (const r of candidateRecords) {
        if (next[r.id]) {
          next[r.id] = { ...next[r.id], selected: nextVal };
        }
      }
      return next;
    });
  };

  const sentKey = useRef<string | undefined>(undefined);
  const tries = useRef<ReadonlyArray<string>>([]);
  const close = () => {
    tries.current = [];
    onClose();
  };
  const copyOutcome = useFetcherOutcome(fetcher, {
    onSuccess: () => {
      copyKey.used(sentKey.current);
      close();
    },
    onFailure: (answer) => {
      if (isSavedEarlier(answer)) {
        copyKey.used(sentKey.current);
      }
    },
  });
  const copyBlocked = copyOutcome.status === "failed" && isSavedEarlier(fetcher.data);
  const handleClose = () => {
    if (copyOutcome.pending) {
      return;
    }
    copyOutcome.dismiss();
    close();
  };

  // Submit bulk create
  // Copy stays on, as in every pop-up (RC-12): with nothing selected, pressing it says so.
  const nothingChosen = useAlertInView("copy-nothing-chosen");

  const handleSubmit = () => {
    const request = copyTaxYearRequest({
      records: candidateRecords,
      rows: rowStates,
      sourceYear,
      targetYear,
      endEarlier: capPreviousOpenEnded,
    });

    if (request.records.length === 0) {
      nothingChosen.show();
      return;
    }

    const requestId = copyKey.current(newRequestId);
    const thisTry = JSON.stringify(request);
    const earlierTries = tries.current;
    const sameAsEveryTry =
      earlierTries.length > 0 && earlierTries.every((earlier) => earlier === thisTry);
    sentKey.current = requestId;
    tries.current = [...earlierTries, thisTry];
    copyOutcome.begin();
    void fetcher.submit(
      {
        intent: "bulk-create-transactions",
        records: JSON.stringify(request.records),
        capPreviousRecordIds: JSON.stringify(request.capPreviousRecordIds),
        requestId,
        ...(sameAsEveryTry && { sameAsEveryTry: "1" }),
      },
      { method: "POST" },
    );
  };

  const selectedCount = candidateRecords.filter((r) => rowStates[r.id]?.selected).length;

  const allYearOptions = useMemo(
    () =>
      copyTaxYearOptions({
        years: availableYears,
        records,
        currentTaxYear: getCurrentUKTaxYear(),
        chosen: [sourceYear, targetYear],
      }),
    [availableYears, records, sourceYear, targetYear],
  );

  // Sorted by the record as saved (not the name being typed), so a row never moves while it is edited.
  const { sortedRows, getSortProps } = useTableSort({
    rows: candidateRecords,
    columns: {
      name: { value: (r) => r.name },
      section: { value: (r) => RECORD_GROUP_LABEL[recordGroup(r)] },
      frequency: { value: (r) => FREQUENCY_LABEL[r.frequency] },
      amount: {
        value: (r) => (r.type === "income" ? 1 : -1) * (Number(r.amount) || 0),
        firstDirection: "desc",
      },
    },
  });

  const yearOptions = allYearOptions.map((y) => (
    <option key={y} value={y}>
      {y}
    </option>
  ));

  return (
    <Dialog
      open={open}
      onOpenChange={(val) => {
        if (!val) {
          handleClose();
        }
      }}
      title={COPY_TAX_YEAR.title}
      description={COPY_TAX_YEAR.description}
      size="lg"
      id="copy-tax-year-dialog"
    >
      <div className={s.body()}>
        <div className={s.controlsBar()}>
          <div className={s.yearTransfer()}>
            <div className={s.yearField()}>
              <FormField label={COPY_TAX_YEAR.from}>
                {(field) => (
                  <Select
                    {...controlProps(field)}
                    value={sourceYear}
                    onChange={(e) => setSourceYear(e.target.value)}
                  >
                    {yearOptions}
                  </Select>
                )}
              </FormField>
            </div>
            <span className={s.yearArrow()}>
              <Icon icon={ArrowRight} size="sm" />
            </span>
            <div className={s.yearField()}>
              <FormField label={COPY_TAX_YEAR.to}>
                {(field) => (
                  <Select
                    {...controlProps(field)}
                    value={targetYear}
                    onChange={(e) => setTargetYear(e.target.value)}
                  >
                    {yearOptions}
                  </Select>
                )}
              </FormField>
            </div>
          </div>

          <FormField label={COPY_TAX_YEAR.source}>
            {(field) => (
              <Select
                {...controlProps(field)}
                value={sectionFilter}
                onChange={(e) => {
                  const filter = oneOf(SECTION_FILTERS, e.target.value);
                  if (filter) {
                    setSectionFilter(filter);
                  }
                }}
              >
                {COPY_SOURCE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </Select>
            )}
          </FormField>

          <Switch
            checked={recurringOnly}
            hint={COPY_TAX_YEAR.regularOnlyHint}
            label={COPY_TAX_YEAR.regularOnly}
            onChange={(e) => setRecurringOnly(e.target.checked)}
          />
        </div>

        <div className={s.toolbar()}>
          <div className={s.adjustGroup()}>
            <span className={s.mutedText()}>{COPY_TAX_YEAR.changeBy}</span>
            {COPY_CHANGES.map(({ pct, label }) => (
              <Button
                key={pct}
                size="sm"
                type="button"
                variant="secondary"
                onClick={() => handleApplyPercentage(pct)}
              >
                {label}
              </Button>
            ))}
          </div>

          {copiesForward ? (
            <Checkbox
              checked={capPreviousOpenEnded}
              label={endEarlierRecords(targetYear)}
              onChange={(e) => setCapPreviousOpenEnded(e.target.checked)}
            />
          ) : null}
        </div>

        <section
          aria-label={COPY_TAX_YEAR.records}
          // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- keyboard users must be able to scroll the wide table
          tabIndex={0}
          className={s.tableScroll()}
        >
          {candidateRecords.length === 0 ? (
            <div className={s.empty()}>{nothingToCopy(sourceYear)}</div>
          ) : (
            <table className={s.table()}>
              <thead className={s.headRow()}>
                <tr>
                  <th className={s.th({ align: "center", narrow: true })}>
                    <Checkbox
                      checked={allSelected}
                      className={s.tableCheckbox()}
                      indeterminate={someSelected && !allSelected}
                      label={<VisuallyHidden>{COPY_TAX_YEAR.selectAll}</VisuallyHidden>}
                      onChange={toggleSelectAll}
                    />
                  </th>
                  <Th bare className={s.th()} {...getSortProps("name")}>
                    New name ({targetYear})
                  </Th>
                  <Th bare className={s.th()} {...getSortProps("section")}>
                    Section
                  </Th>
                  <Th bare className={s.th()} {...getSortProps("frequency")}>
                    Frequency
                  </Th>
                  <Th
                    align="end"
                    bare
                    className={s.th({ align: "end" })}
                    {...getSortProps("amount")}
                  >
                    {amountIn(sourceYear)}
                  </Th>
                  <th className={s.th({ align: "end", amount: true })}>New amount (£)</th>
                </tr>
              </thead>
              <tbody>
                {sortedRows.map((record) => {
                  const st = rowStates[record.id] || {
                    selected: false,
                    name: record.name,
                    amount: Number(record.amount) || 0,
                  };
                  const isIncome = record.type === "income";

                  return (
                    <tr key={record.id} className={s.row({ selected: st.selected })}>
                      <td className={s.td({ align: "center" })}>
                        <Checkbox
                          checked={st.selected}
                          className={s.tableCheckbox()}
                          label={<VisuallyHidden>{copyRecordName(record.name)}</VisuallyHidden>}
                          onChange={(e) =>
                            setRowStates((prev) => ({
                              ...prev,
                              [record.id]: { ...st, selected: e.target.checked },
                            }))
                          }
                        />
                      </td>
                      <td className={s.td()}>
                        <TextInput
                          aria-label={newNameFor(record.name)}
                          autoComplete="off"
                          value={st.name}
                          disabled={!st.selected}
                          onChange={(e) =>
                            setRowStates((prev) => ({
                              ...prev,
                              [record.id]: { ...st, name: e.target.value },
                            }))
                          }
                        />
                      </td>
                      <td className={s.td()}>
                        <StatusBadge variant={SOURCE_TONE[record.source]}>
                          {RECORD_GROUP_LABEL[recordGroup(record)]}
                        </StatusBadge>
                      </td>
                      <td className={s.td()}>{FREQUENCY_LABEL[record.frequency]}</td>
                      <td className={s.td({ align: "end", muted: true })}>
                        {isIncome ? "+" : "-"}
                        {formatCurrencyDecimal(Number(record.amount) || 0)}
                      </td>
                      <td className={s.td({ align: "end" })}>
                        <CurrencyInput
                          aria-label={newAmountFor(record.name)}
                          disabled={!st.selected}
                          value={st.amount}
                          onValueChange={(v) =>
                            setRowStates((prev) => ({
                              ...prev,
                              [record.id]: { ...st, amount: v ?? 0 },
                            }))
                          }
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </section>

        {skippedSalaryCount > 0 ? (
          <p className={s.mutedText()} data-testid="copy-salary-skipped">
            {COPY_TAX_YEAR.salarySkipped}
          </p>
        ) : null}
        {skippedUnlistedCount > 0 ? (
          <p className={s.mutedText()} data-testid="copy-unlisted-skipped">
            {COPY_TAX_YEAR.unlistedSkipped}
          </p>
        ) : null}

        <p className={s.mutedText()}>
          <strong>{selectedCount}</strong> of {candidateRecords.length} records selected to copy
          into <strong>{targetYear}</strong>.
        </p>
        {nothingChosen.isShown && selectedCount === 0 ? (
          <InlineAlert {...nothingChosen.alertProps} tone="danger">
            {COPY_TAX_YEAR.nothingChosen}
          </InlineAlert>
        ) : null}
        {copyOutcome.error ? <InlineAlert tone="danger">{copyOutcome.error}</InlineAlert> : null}
        <FormActions>
          <Button type="button" variant="ghost" onClick={handleClose}>
            {COPY_TAX_YEAR.cancel}
          </Button>
          <Button
            type="button"
            variant="primary"
            disabled={copyBlocked}
            pending={fetcher.state !== "idle"}
            onClick={handleSubmit}
          >
            <Icon icon={Copy} size="sm" />
            {COPY_TAX_YEAR.copy}
          </Button>
        </FormActions>
      </div>
    </Dialog>
  );
};

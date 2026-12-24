import type { NetWorthBasis } from "@flump/finance-engine";
import {
  Button,
  CurrencyInput,
  controlProps,
  Dialog,
  FormField,
  InlineAlert,
  Illustration,
  OrbImage,
  Select,
  Sheet,
  StatusBadge,
} from "@repo/ui";
import { useMemo, useState } from "react";
import type { FC } from "react";
import { useAlertInView } from "~/hooks/useAlertInView";
import { useFormatCurrency } from "~/hooks/useFormatCurrency";
import { buildCheckInSummary } from "../../checkInModel";
import type { CheckInAccountInput } from "../../checkInModel";
import {
  CHECK_IN_COPY,
  keepRestLabel,
  keptText,
  monthHasBalancesText,
  nothingRecordedText,
  savedMonthText,
  statusText,
} from "../../snapshotCopy";
import {
  addMonths,
  buildCheckInRows,
  buildSnapshotPayload,
  compareMonths,
  formatMonth,
  latestUnrecordedMonth,
  userRecordedMonths,
} from "../../snapshotModel";
import type { AccountDetailInput, MonthKey } from "../../snapshotModel";
import { useBelowMd } from "../../useBelowMd";
import { useCheckIn } from "../../useCheckIn";
import type { SaveSnapshot } from "../../useSaveSnapshot";
import { CheckInCard } from "../CheckInCard/CheckInCard";
import { CheckInList } from "../CheckInList/CheckInList";
import { focusCheckInStep } from "../CheckInStep/CheckInStep";
import { CheckInSummary } from "../CheckInSummary/CheckInSummary";
import {
  accountList,
  accountName,
  accountRow,
  accountStatus,
  checkInIntro,
  checkInOrbLeft,
  checkInOrbRight,
  checkInPicture,
  checkInScene,
  connectedValue,
  footerRow,
  keepRow,
  keptStatus,
  monthNote,
  monthPicker,
  summaryLine,
} from "./CheckInSheet.styles";

export type CheckInMode = "checkIn" | "backfill";

export interface CheckInSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Loans and mortgages may carry their rate, payment, term and fixed-rate end. */
  accounts: ReadonlyArray<CheckInAccountInput>;
  accountDetails: ReadonlyArray<AccountDetailInput>;
  /** The current Europe/London month. */
  currentMonth: MonthKey;
  /** "checkIn" records the current month; "backfill" lets the user pick any earlier month. */
  mode?: CheckInMode;
  onSave: SaveSnapshot;
  /** The user's net worth choices: rows they leave out say "Not counted in net worth". */
  basis: NetWorthBasis;
  /**
   * Whether this month's check-in was finished (`snapshot_checkins`). Only then does the sheet open
   * on its summary; a month with history rows but no finished check-in opens on the account list.
   */
  checkedIn?: boolean;
  /**
   * The page's check-in button ("Start monthly check-in", or "See this month's check-in" once it is
   * done), where focus returns on close when the check-in opened
   * with nothing focused (from `?checkIn=1`).
   */
  returnFocusTo?: () => HTMLElement | null;
}

const CHECK_IN_TITLE = "Monthly check-in";

/**
 * The first of these elements that is shown (a page can hold one check-in button for phones and
 * one from md, with CSS hiding the other), for `returnFocusTo`.
 */
export const firstShownElement = (ids: ReadonlyArray<string>) => (): HTMLElement | null => {
  for (const id of ids) {
    const el = document.getElementById(id);
    if (el && el.getClientRects().length > 0) {
      return el;
    }
  }
  return ids.map((id) => document.getElementById(id)).find((el) => el !== null) ?? null;
};

/** Earliest month the backend accepts (E30 PR1 `EARLIEST_SNAPSHOT`). */
const EARLIEST_YEAR = 2000;
const EARLIEST_MONTH: MonthKey = `${EARLIEST_YEAR}-01`;

const MONTH_OPTIONS = Array.from({ length: 12 }, (_, i) => ({
  value: String(i + 1).padStart(2, "0"),
  label: new Intl.DateTimeFormat("en-GB", { month: "long", timeZone: "UTC" }).format(
    new Date(Date.UTC(2000, i, 1)),
  ),
}));

/**
 * The monthly check-in. "checkIn" goes account by account (R2-5): one card per account on a phone,
 * one list from md, each answer saved as it is given. "backfill" keeps the list form for an
 * earlier month.
 */
export const CheckInSheet: FC<CheckInSheetProps> = (props) =>
  props.mode === "backfill" ? <ListFormSheet {...props} /> : <MonthlyCheckInSheet {...props} />;

/**
 * The account-by-account check-in for the current month. Each answer is saved quietly as it is
 * given; saved data reloads once, when the sheet closes.
 */
const MonthlyCheckInSheet: FC<CheckInSheetProps> = ({
  open,
  onOpenChange,
  accounts,
  accountDetails,
  currentMonth,
  onSave,
  basis,
  returnFocusTo,
  checkedIn = false,
}) => {
  const checkIn = useCheckIn({
    accounts,
    accountDetails,
    month: currentMonth,
    open,
    onSave,
    checkedIn,
  });
  const phone = useBelowMd();
  const { steps, answers, finished } = checkIn;
  const summary = useMemo(
    () =>
      finished
        ? buildCheckInSummary(steps, answers, accounts, accountDetails, currentMonth, basis)
        : null,
    [finished, steps, answers, accounts, accountDetails, currentMonth, basis],
  );

  // The one-press keep (E38 S1): offered while two or more open balances can be kept as they are.
  // Afterwards a step left open (a calculated figure, no saved balance, a typed figure) takes the
  // focus; with none left the summary shows, and "Change a balance" still corrects any figure.
  const keepRest = async () => {
    const count = await checkIn.keepRest();
    if (count === 0) {
      return;
    }
    const next = checkIn.steps.findIndex(
      (s) => !checkIn.keepable.includes(s) && !checkIn.isDone(s.accountId),
    );
    const target = next === -1 ? null : checkIn.steps[next];
    if (!target) {
      return;
    }
    // On a phone the card moves to it and focuses its field as it shows; the field is focused here
    // too, so the focus never drops to the page when the Keep button goes away.
    if (phone) {
      checkIn.setIndex(next);
    }
    setTimeout(() => focusCheckInStep(target.accountId), 0);
  };
  const keepCount = checkIn.keepable.length;
  // Always on the page, so a screen reader hears the count when it is said into it.
  const keptLine = (
    // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a live region on the existing element; <output> is a form-associated element and would change the markup and accessibility tree.
    <p className={keptStatus()} data-testid="checkin-kept" id="checkin-kept" role="status">
      {checkIn.kept !== null ? keptText(checkIn.kept) : null}
    </p>
  );

  const handleOpenChange = (next: boolean) => {
    if (!next && checkIn.takeDirty()) {
      onSave.refresh?.();
    }
    onOpenChange(next);
  };

  const month = formatMonth(currentMonth);
  // The instructions show on the first step only: the summary drops them, and on a phone so does
  // every card after the first. The desktop list is one step.
  const showInstructions = !summary && (!phone || checkIn.index === 0);
  // The month leads the description: a title with it wraps at "check-" on a phone.
  const description = showInstructions ? `${month}. ${CHECK_IN_COPY.description}` : month;
  // The kept line sits above every branch, so the same live region stays on the page from the
  // list to the summary and its count is heard.
  const inner =
    steps.length === 0 ? (
      <p className={checkInIntro()}>{CHECK_IN_COPY.empty}</p>
    ) : summary ? (
      <CheckInSummary
        month={currentMonth}
        onChangeBalance={checkIn.reopen}
        onDone={() => handleOpenChange(false)}
        summary={summary}
      />
    ) : (
      <>
        {/* Above the accounts, so a keyboard user reaches it in a hop from the first field. */}
        {keepCount >= 2 ? (
          <div className={keepRow()}>
            <Button
              data-testid="checkin-keep-rest"
              id="checkin-keep-rest"
              onClick={() => void keepRest()}
              size="sm"
              type="button"
              variant="secondary"
            >
              {keepRestLabel(keepCount, keepCount === steps.length)}
            </Button>
          </div>
        ) : null}
        {phone ? <CheckInCard checkIn={checkIn} /> : <CheckInList checkIn={checkIn} />}
        {checkIn.allAnswered ? (
          // Every balance has a figure this month, but the check-in was not finished (a balance
          // saved on its own counts as a figure, not as a check-in): finish it here.
          <div className={footerRow()}>
            <Button onClick={() => void checkIn.finish()} type="button">
              {CHECK_IN_COPY.finish}
            </Button>
          </div>
        ) : null}
        {showInstructions ? (
          <div className={checkInScene()} data-checkin-scene="">
            <OrbImage className={checkInOrbLeft()} emphasis="quiet" size={40} tone="sky" />
            <span className={checkInPicture()}>
              <Illustration
                id="checkin-start-scene"
                scene="check-in"
                size="sm"
                variant="document"
              />
            </span>
            <OrbImage className={checkInOrbRight()} emphasis="quiet" size={24} tone="violet" />
          </div>
        ) : null}
      </>
    );
  const body = (
    <>
      {keptLine}
      {inner}
    </>
  );

  // Opened with every account already recorded, only the short summary shows: from md that is a
  // dialog, not a full-height side sheet (STYLE-GUIDE 12.3). On a phone both rise from the bottom.
  if (summary && checkIn.openedFinished && !phone) {
    return (
      <Dialog
        description={description}
        id="snapshot-check-in"
        onOpenChange={handleOpenChange}
        open={open}
        returnFocusTo={returnFocusTo}
        size="sm"
        title={CHECK_IN_TITLE}
      >
        {body}
      </Dialog>
    );
  }

  return (
    <Sheet
      description={description}
      id="snapshot-check-in"
      onOpenChange={handleOpenChange}
      open={open}
      returnFocusTo={returnFocusTo}
      side="right"
      title={CHECK_IN_TITLE}
    >
      {body}
    </Sheet>
  );
};

/**
 * The list form (E30), for back-fill. Lists every account with the value that month already holds.
 * A month with none starts empty and shows the latest earlier figure beside the field, so only
 * recorded and typed figures are ever saved. Months the bank sync fills in are read-only; the
 * months before it are open. Saving writes saved data (`PUT /snapshots/:month`), skips an empty
 * field, and moves to the next month in the direction the user is working.
 */
const ListFormSheet: FC<CheckInSheetProps> = ({
  open,
  onOpenChange,
  accounts,
  accountDetails,
  currentMonth,
  onSave,
  basis,
  returnFocusTo,
}) => {
  const { formatCurrencyDecimal } = useFormatCurrency();
  const latestPast = addMonths(currentMonth, -1);
  // Months that already hold a balance for an account the user fills in: back-fill opens on the
  // latest earlier month with none, and says when the chosen month has some. The months a bank
  // fills in are left out: the sheet cannot change them.
  const recorded = useMemo(
    () => userRecordedMonths(accounts, accountDetails, currentMonth),
    [accountDetails, accounts, currentMonth],
  );
  const openingMonth = latestUnrecordedMonth(recorded, latestPast, EARLIEST_MONTH);
  const [month, setMonth] = useState<MonthKey>(openingMonth);
  const rows = useMemo(
    () => buildCheckInRows(accounts, accountDetails, month, currentMonth, basis),
    [accounts, accountDetails, month, currentMonth, basis],
  );
  // Only what the user typed for the month shown: saved data reloading after a save never replaces
  // it, and the rest of the form follows the saved rows.
  const [typed, setTyped] = useState<Record<string, number | null>>({});
  // What each month was saved as since the saved data last loaded: going back to a month before
  // the reload lands (or when it fails) shows the figure just saved, never the one it replaced.
  const [justSavedValues, setJustSavedValues] = useState<Record<MonthKey, Record<string, number>>>(
    {},
  );
  const [shownDetails, setShownDetails] = useState(accountDetails);
  if (shownDetails !== accountDetails) {
    setShownDetails(accountDetails);
    setJustSavedValues({});
  }
  const values: Record<string, number | null> = {
    ...Object.fromEntries(rows.map((r) => [r.accountId, r.prefill])),
    ...justSavedValues[month],
    ...typed,
  };
  const [lastSaved, setLastSaved] = useState<MonthKey | null>(null);
  // Which way the user is working: back a month after each save, or forward.
  const [forward, setForward] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [pending, setPending] = useState(false);
  // Save stays on, as in every pop-up (RC-12): with no balance entered, pressing it says so.
  const {
    alertProps,
    isShown: nothingEntered,
    show: showNothingEntered,
    reset: resetNothingEntered,
  } = useAlertInView("snapshot-nothing-entered");

  const showMonth = (next: MonthKey) => {
    setMonth(next);
    setTyped({});
    resetNothingEntered();
  };

  // Read when the sheet opens only: saved data reloading under an open sheet must not move the
  // picker the user is looking at.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      showMonth(openingMonth);
      setLastSaved(null);
      setForward(false);
      setJustSaved(false);
    }
  }

  const { payload, saved, skipped } = buildSnapshotPayload(rows, values, { isCurrentMonth: false });
  const manualCount = rows.filter((r) => !r.isConnected).length;

  const [year, monthPart] = month.split("-") as [string, string];
  // Back-fill offers earlier months only: this year stops at last month, and in January this
  // year has none, so the Year list starts at last year.
  const [latestYear, latestMonthPart] = latestPast.split("-") as [string, string];
  const newestYear = Number(latestYear);
  const yearOptions = Array.from({ length: newestYear - EARLIEST_YEAR + 1 }, (_, i) => {
    const y = String(newestYear - i);
    return { value: y, label: y };
  });
  const monthOptions =
    year === latestYear ? MONTH_OPTIONS.filter((o) => o.value <= latestMonthPart) : MONTH_OPTIONS;
  const monthHasBalances = recorded.has(month);
  const monthNotes = [
    justSaved && lastSaved ? savedMonthText(lastSaved, month) : null,
    monthHasBalances ? monthHasBalancesText(month) : null,
  ].filter((note) => note !== null);
  const pickMonth = (nextYear: string, nextMonth: string) => {
    let next: MonthKey = `${nextYear}-${nextMonth}`;
    // Back-fill is for earlier months only; clamp a pick at or after this month to last month.
    if (compareMonths(next, latestPast) > 0) {
      next = latestPast;
    }
    setJustSaved(false);
    showMonth(next);
  };

  // Held open while a save is on its way, so its outcome is always said here.
  const changeOpen = (next: boolean) => {
    if (!pending) {
      onOpenChange(next);
    }
  };

  const handleSave = async () => {
    if (pending) {
      return;
    }
    if (saved === 0) {
      showNothingEntered();
      return;
    }
    setPending(true);
    const ok = await onSave({ month, payload, saved, skipped });
    setPending(false);
    if (!ok) {
      return;
    }
    const moved = lastSaved === null ? 0 : compareMonths(month, lastSaved);
    const goForward = moved === 0 ? forward : moved > 0;
    const next = addMonths(month, goForward ? 1 : -1);
    setForward(goForward);
    setJustSavedValues((prev) => ({
      ...prev,
      [month]: {
        ...prev[month],
        ...Object.fromEntries(payload.values.map((v) => [v.accountId, v.value])),
      },
    }));
    setLastSaved(month);
    setJustSaved(true);
    showMonth(
      compareMonths(next, latestPast) > 0 || compareMonths(next, EARLIEST_MONTH) < 0 ? month : next,
    );
    // The next month's first field, once it is on the page, so entry carries on from the top.
    setTimeout(() => {
      document.querySelector<HTMLElement>('input[id^="snapshot-value-"]')?.focus();
    }, 0);
  };

  return (
    <Sheet
      description="Choose a month and enter the balances you had then. Leave any account empty to skip it."
      footer={
        <div className={footerRow()}>
          <Button
            id="snapshot-close"
            disabled={pending}
            onClick={() => changeOpen(false)}
            type="button"
            variant="ghost"
          >
            {lastSaved === null ? "Cancel" : "Done"}
          </Button>
          <Button
            id="snapshot-save"
            data-testid="snapshot-save"
            onClick={() => void handleSave()}
            pending={pending}
            type="button"
          >
            Save balances
          </Button>
        </div>
      }
      id="snapshot-check-in"
      onOpenChange={changeOpen}
      open={open}
      returnFocusTo={returnFocusTo}
      side="right"
      title="Add an earlier month"
    >
      <fieldset className={monthPicker()} disabled={pending}>
        <legend className={checkInIntro()}>Month to record</legend>
        <FormField label="Month">
          {(field) => (
            <Select
              {...controlProps(field)}
              onChange={(e) => pickMonth(year, e.target.value)}
              options={monthOptions}
              value={monthPart}
            />
          )}
        </FormField>
        <FormField label="Year">
          {(field) => (
            <Select
              {...controlProps(field)}
              onChange={(e) => pickMonth(e.target.value, monthPart)}
              options={yearOptions}
              value={year}
            />
          )}
        </FormField>
        {/* Always on the page, so a screen reader hears the note when a month change adds it. */}
        <p
          className={monthNote()}
          data-testid="snapshot-month-recorded"
          id="snapshot-month-recorded"
          // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a live region on the existing element; <output> is a form-associated element and would change the markup and accessibility tree.
          role="status"
        >
          {monthNotes.length > 0 ? monthNotes.join(" ") : null}
        </p>
      </fieldset>

      {rows.length === 0 ? (
        <p className={checkInIntro()}>Add an account first, then its balance appears here.</p>
      ) : (
        <ul aria-label={`Balances for ${formatMonth(month)}`} className={accountList()}>
          {rows.map((row) => {
            const label = row.isLiability ? `${row.name}: amount owed` : `${row.name}: balance`;
            return (
              <li className={accountRow()} key={`${month}-${row.accountId}`}>
                <div>
                  <p className={accountName()}>{row.name}</p>
                  {row.isConnected ? (
                    <StatusBadge variant="info">
                      {statusText("connected", month, row.lastRecordedMonth)}
                    </StatusBadge>
                  ) : (
                    <p className={accountStatus()} id={`snapshot-status-${row.accountId}`}>
                      {row.earlierValue !== null && row.lastRecordedMonth !== null
                        ? nothingRecordedText(
                            month,
                            formatCurrencyDecimal(row.earlierValue),
                            row.lastRecordedMonth,
                          )
                        : statusText(row.status, month, row.lastRecordedMonth, currentMonth)}
                      {row.status === "recorded" &&
                      row.prefill !== null &&
                      values[row.accountId] !== row.prefill
                        ? `: ${formatCurrencyDecimal(row.prefill)}`
                        : ""}
                      {row.outsideNetWorth ? ". Not counted in net worth" : ""}
                    </p>
                  )}
                </div>
                {row.isConnected ? (
                  <p className={connectedValue()}>
                    {row.prefill === null ? "Not set" : formatCurrencyDecimal(row.prefill)}
                  </p>
                ) : (
                  <CurrencyInput
                    aria-describedby={`snapshot-status-${row.accountId}`}
                    aria-label={label}
                    data-testid={`snapshot-value-${row.accountId}`}
                    disabled={pending}
                    id={`snapshot-value-${row.accountId}`}
                    onValueChange={(v) => setTyped((prev) => ({ ...prev, [row.accountId]: v }))}
                    value={values[row.accountId] ?? null}
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}

      {nothingEntered && saved === 0 ? (
        <InlineAlert {...alertProps} tone="danger">
          Enter at least one balance to save.
        </InlineAlert>
      ) : null}
      {manualCount > 0 ? (
        <p className={summaryLine()}>
          {skipped === 0
            ? `${saved} of ${manualCount} balances ready to save.`
            : `${saved} of ${manualCount} balances ready to save. Empty ones are left as they are.`}
        </p>
      ) : null}
    </Sheet>
  );
};

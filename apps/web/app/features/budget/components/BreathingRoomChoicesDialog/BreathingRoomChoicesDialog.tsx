import { BASIS } from "@flump/copy/budget";
import { budgetRowMonthly, selectBreathingRoomBasis } from "@flump/finance-engine";
import type {
  BreathingRoomChoices,
  BreathingRoomFixedReason,
  RawAccount,
  RawAccountDetail,
} from "@flump/finance-engine";
import { Pencil } from "@flump/icons/web";
import {
  Checkbox,
  Dialog,
  Icon,
  IconButton,
  InlineAlert,
  infoTipTriggerRecipe,
  Money,
  Switch,
} from "@repo/ui";
import { useMemo, useState } from "react";
import type { FC } from "react";
import { getCategoryLabel } from "~/types/budget";
import type { BudgetEntry } from "~/types/budget";
import {
  amountHint,
  choicesBody,
  choicesGroup,
  choicesHeading,
  choicesHelper,
  choicesList,
  fixedRow,
} from "./BreathingRoomChoicesDialog.styles";

/** The pencil's name and the dialog's title: one phrase, so the button names what it opens. */
export const BREATHING_ROOM_EDIT_LABEL = "Edit breathing room";
const BREATHING_ROOM_CHOICES_INTRO =
  "Breathing room is the money in the accounts ticked here over your essential spending, less any income you keep. Changes are saved straight away.";
export const BREATHING_ROOM_CHOICES_ERROR =
  "We could not save that change. Nothing has changed. Try again.";

/** Why a row always counts, in words. */
const FIXED_REASON: Record<BreathingRoomFixedReason, string> = {
  housing: "From your housing details, always counted",
  debt: "Debt payments are always counted",
};

/** The profile fields the two stored choices save to. */
interface BreathingRoomChoicesUpdate {
  breathingRoomExcludedAccountIds?: Array<string>;
  breathingRoomKeptIncomeIds?: Array<string>;
}

export interface BreathingRoomChoicesDialogProps {
  /** The page's rows, linked lines included, as "Where your money goes" lists them. */
  entries: ReadonlyArray<BudgetEntry>;
  accounts: ReadonlyArray<RawAccount & { id: string; name: string }>;
  accountDetails: ReadonlyArray<RawAccountDetail>;
  /** The saved choices (`breathingRoomChoicesFromProfile`). */
  choices: BreathingRoomChoices;
  /** Saves one change to the stored choices. Rejects when the save fails. */
  onSaveChoices: (update: BreathingRoomChoicesUpdate) => Promise<void>;
  /**
   * Saves an entry's Essential flag: the same flag and write as Edit budget's switch. Null for a
   * row with no saved entry behind it, which then shows whether it counts and cannot change here.
   */
  essentialSaverFor: (entry: BudgetEntry) => ((isEssential: boolean) => Promise<void>) | null;
}

/** The ticks on screen, and the saved choices they were laid over. */
interface ShownChoices extends BreathingRoomChoices {
  from: BreathingRoomChoices;
}

/** A row id made safe for an element id. */
const domId = (id: string) => id.replaceAll(/[^a-z0-9-]/gi, "-");

/**
 * Breathing room's edit button (owner, 20 Dec 2026, B14): a pencil in the section's corner that
 * opens what the figure counts, each change saved in place so the figure moves without leaving
 * the page. Three groups: which spending is essential (the entries' own Essential flag, as in Edit
 * budget), which accounts it may draw on, and which income keeps coming in. By default every
 * account is ticked and no income is, the figure as it always was. The words state what each
 * choice does and never suggest which is better.
 */
export const BreathingRoomChoicesDialog: FC<BreathingRoomChoicesDialogProps> = ({
  entries,
  accounts,
  accountDetails,
  choices,
  onSaveChoices,
  essentialSaverFor,
}) => {
  const [open, setOpen] = useState(false);
  // The ticks shown: the saved choices, with a change laid over them while it saves. New saved
  // choices (the page reloads after a save) replace the overlay, worked out during render.
  const [shown, setShown] = useState<ShownChoices>({ from: choices, ...choices });
  const current: ShownChoices = shown.from === choices ? shown : { from: choices, ...choices };
  const excluded = current.excludedAccountIds;
  const kept = current.keptIncomeIds;
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { drawOn, spending } = useMemo(
    () => selectBreathingRoomBasis(entries, accounts, accountDetails),
    [entries, accounts, accountDetails],
  );
  const income = useMemo(
    () =>
      entries.flatMap((entry) => {
        const monthly = entry.isIncome && !entry.notSet ? budgetRowMonthly(entry) : 0;
        return monthly > 0 ? [{ entry, monthly }] : [];
      }),
    [entries],
  );

  // One save at a time: while one is in flight the controls stay focusable (aria-disabled) and
  // further changes are ignored, so the saved lists never cross.
  const run = async (apply: () => void, undo: () => void, save: () => Promise<void>) => {
    if (saving) {
      return;
    }
    apply();
    setSaving(true);
    setError(null);
    try {
      await save();
    } catch {
      undo();
      setError(BREATHING_ROOM_CHOICES_ERROR);
    } finally {
      setSaving(false);
    }
  };

  // Only ids this dialog lists are saved back: an account closed or an income line deleted since
  // drops out on the next save, so the stored lists never fill with ids that name nothing.
  const listedAccounts = new Set(drawOn.map(({ account }) => account.id));
  const listedIncome = new Set(income.map(({ entry }) => entry.id));

  const toggleAccount = (id: string, drawnOn: boolean) => {
    const others = excluded.filter((x) => x !== id && listedAccounts.has(x));
    const next = drawnOn ? others : [...others, id];
    void run(
      () => setShown({ ...current, excludedAccountIds: next }),
      () => setShown(current),
      () => onSaveChoices({ breathingRoomExcludedAccountIds: next }),
    );
  };

  const toggleIncome = (id: string, keep: boolean) => {
    const others = kept.filter((x) => x !== id && listedIncome.has(x));
    const next = keep ? [...others, id] : others;
    void run(
      () => setShown({ ...current, keptIncomeIds: next }),
      () => setShown(current),
      () => onSaveChoices({ breathingRoomKeptIncomeIds: next }),
    );
  };

  const toggleEssential = (save: (on: boolean) => Promise<void>, on: boolean) => {
    // The flag is the entry's own: the page's rows update when the save lands.
    void run(
      () => undefined,
      () => undefined,
      () => save(on),
    );
  };

  return (
    <>
      <IconButton
        aria-haspopup="dialog"
        className={infoTipTriggerRecipe()}
        data-testid="breathing-room-edit"
        id="breathing-room-edit"
        label={BREATHING_ROOM_EDIT_LABEL}
        onClick={() => setOpen(true)}
        size="sm"
        tooltip={BREATHING_ROOM_EDIT_LABEL}
        variant="ghost"
      >
        <Icon icon={Pencil} size="sm" />
      </IconButton>
      <Dialog
        id="breathing-room-edit-dialog"
        onOpenChange={setOpen}
        open={open}
        returnFocusTo={() => document.getElementById("breathing-room-edit")}
        size="md"
        title={BREATHING_ROOM_EDIT_LABEL}
      >
        <div className={choicesBody()} data-testid="breathing-room-choices">
          <p className={choicesHelper()} id="breathing-room-choices-intro">
            {BREATHING_ROOM_CHOICES_INTRO}
          </p>

          <section aria-labelledby="breathing-room-choices-spending" className={choicesGroup()}>
            <h3 className={choicesHeading()} id="breathing-room-choices-spending">
              Essential spending it covers
            </h3>
            <p className={choicesHelper()}>
              Debt payments, and housing from your housing details, always count.
            </p>
            {spending.length > 0 ? (
              <ul className={choicesList()}>
                {spending.map(({ entry, monthly, fixedReason }) => {
                  const rowId = `breathing-room-essential-${domId(entry.id)}`;
                  const hint = (
                    <span className={amountHint()}>
                      {getCategoryLabel(entry.category)},{" "}
                      <Money size="sm" tone="muted" value={monthly} /> a month
                    </span>
                  );
                  const save = fixedReason === null ? essentialSaverFor(entry) : null;
                  return (
                    <li key={entry.id}>
                      {save ? (
                        <Switch
                          aria-disabled={saving || undefined}
                          checked={entry.isEssential}
                          data-testid={rowId}
                          hint={hint}
                          id={rowId}
                          label={entry.name}
                          onChange={(e) => toggleEssential(save, e.target.checked)}
                        />
                      ) : (
                        <div className={fixedRow()} data-testid={rowId} id={rowId}>
                          <span>{entry.name}</span>
                          <span className={choicesHelper()}>
                            {hint}.{" "}
                            {fixedReason
                              ? FIXED_REASON[fixedReason]
                              : entry.isEssential
                                ? "Counted"
                                : "Not counted"}
                          </span>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className={choicesHelper()}>{BASIS.noSpending}</p>
            )}
          </section>

          <section aria-labelledby="breathing-room-choices-accounts" className={choicesGroup()}>
            <h3 className={choicesHeading()} id="breathing-room-choices-accounts">
              {BASIS.accountsHeading}
            </h3>
            <p className={choicesHelper()}>
              Current, savings and investment accounts. Pensions are not counted.
            </p>
            {drawOn.length > 0 ? (
              <ul className={choicesList()}>
                {drawOn.map(({ account, balance }) => {
                  const rowId = `breathing-room-account-${domId(account.id)}`;
                  return (
                    <li key={account.id}>
                      <Checkbox
                        aria-disabled={saving || undefined}
                        checked={!excluded.includes(account.id)}
                        data-testid={rowId}
                        hint={
                          <span className={amountHint()}>
                            <Money size="sm" tone="muted" value={balance} />
                          </span>
                        }
                        id={rowId}
                        label={account.name}
                        onChange={(e) => toggleAccount(account.id, e.target.checked)}
                      />
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className={choicesHelper()}>{BASIS.noAccounts}</p>
            )}
          </section>

          <section aria-labelledby="breathing-room-choices-income" className={choicesGroup()}>
            <h3 className={choicesHeading()} id="breathing-room-choices-income">
              Income you would keep
            </h3>
            <p className={choicesHelper()}>
              Income that would carry on if your pay stopped. It is taken off what is drawn from
              your savings each month.
            </p>
            {income.length > 0 ? (
              <ul className={choicesList()}>
                {income.map(({ entry, monthly }) => {
                  const rowId = `breathing-room-income-${domId(entry.id)}`;
                  return (
                    <li key={entry.id}>
                      <Checkbox
                        aria-disabled={saving || undefined}
                        checked={kept.includes(entry.id)}
                        data-testid={rowId}
                        hint={
                          <span className={amountHint()}>
                            <Money size="sm" tone="muted" value={monthly} /> a month
                          </span>
                        }
                        id={rowId}
                        label={entry.name}
                        onChange={(e) => toggleIncome(entry.id, e.target.checked)}
                      />
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className={choicesHelper()}>No income in your budget yet.</p>
            )}
          </section>

          {error ? (
            <InlineAlert id="breathing-room-choices-error" tone="danger">
              {error}
            </InlineAlert>
          ) : null}
        </div>
      </Dialog>
    </>
  );
};

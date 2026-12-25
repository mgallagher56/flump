import {
  ACCOUNT_FORM,
  FIELD_ERRORS,
  FIX_FIELDS,
  saveFailedMessage,
} from "@flump/copy/accountForms";
/**
 * The combined home form's state on mobile (owner, 10 December 2026: "Two rows, one form"), as
 * web's Accounts dialog holds it: the pair the form opened on, the typed values, what it opened
 * with (an edit sends only what changed) and the key of a save until it is known to have landed.
 * Every rule comes from the engine (`home-form.ts`, `home-form-save.ts`); this hook keeps the state and runs the save and the deletes.
 */
import {
  accountFormTypeOptions,
  deleteMortgageTitle,
  homeAddKey,
  homeDeletePlan,
  homeFormFromPair,
  homeFormProblems,
  homeFormToSave,
  homePairChoices,
  homePairChoose,
  homePairFor,
  homePairToSave,
  newHomeForm,
  otherMortgagesNote,
  propertyPrefillFor,
} from "@flump/finance-engine/account-form";
import type {
  HomeFormState,
  HomeFormTry,
  HomePair,
  HomePairAccount,
} from "@flump/finance-engine/account-form";
import * as Crypto from "expo-crypto";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AccessibilityInfo } from "react-native";
import { useUkRules } from "../../country/ukRules";
import { mayHaveSaved, useAccountWrites } from "../../data/accountWrites";
import type { AccountWriteResult } from "../../data/accountWrites";
import type { FormAccount } from "./useAccountForm";
import { useLeaveWhileOpen } from "./useLeaveWhileOpen";

/** The figures the form reads, by field, so an unreadable one is named before a save. */
export type HomeFigureField =
  | "value"
  | "owed"
  | "interestRate"
  | "monthlyPayment"
  | "termYears"
  | "termExtraMonths"
  | "sharePercent"
  | "mortgageSharePercent"
  | "fixedRateEndDate";

export type HomeFormMode =
  | {
      kind: "add";
      estimate?: boolean;
      withMortgage?: boolean;
      name?: string;
      /** The property's starting kind ("rental" from buy to let's add); "home" when left out. */
      subtype?: "home" | "rental";
      /** Why this form cannot save: what the account form it replaced sent has, or may have, landed. */
      blocked?: string | null;
    }
  | { kind: "edit"; account: FormAccount };

export interface UseHomeFormInput {
  mode: HomeFormMode;
  accounts: ReadonlyArray<FormAccount>;
  partnerMode: boolean;
  onSaved: () => void;
  onDeleted: () => void;
}

interface Start {
  pair: HomePair;
  state: HomeFormState;
  openedRow: HomePairAccount | null;
  /** A save was refused as changed somewhere else since the form opened. */
  refusedBefore?: boolean;
  /** The saves sent with this form's key, none of them known to have landed. */
  tries?: ReadonlyArray<HomeFormTry>;
  /** An earlier save landed that this form cannot carry on from: it has to be opened again. */
  savedEarlier?: boolean;
  /** Another pair was chosen after a save of the last one whose answer was lost. */
  unsettled?: boolean;
}

/** What an unreadable figure says, by field: read when shown, as the words name the currency. */
const unreadMessages = (): Record<HomeFigureField, string> => ({
  value: FIELD_ERRORS.amount,
  owed: FIELD_ERRORS.amount,
  monthlyPayment: FIELD_ERRORS.amount,
  interestRate: FIELD_ERRORS.rate,
  termYears: FIELD_ERRORS.years,
  termExtraMonths: FIELD_ERRORS.months,
  sharePercent: FIELD_ERRORS.share,
  mortgageSharePercent: FIELD_ERRORS.share,
  fixedRateEndDate: FIELD_ERRORS.date,
});

const asPairAccounts = (accounts: ReadonlyArray<FormAccount>): Array<HomePairAccount> =>
  accounts.map((a) => ({ ...a, updatedAt: a.updatedAt ?? undefined }));

/** The start: an edit opens the row's pair; "Add an estimate" opens its mortgage's; else new. */
function homeStartFor(mode: HomeFormMode, accounts: ReadonlyArray<FormAccount>): Start {
  const rows = asPairAccounts(accounts);
  if (mode.kind === "edit") {
    const opened = rows.find((a) => a.id === mode.account.id) ?? {
      ...mode.account,
      updatedAt: mode.account.updatedAt ?? undefined,
    };
    const pair = homePairFor(opened, rows);
    return { pair, state: homeFormFromPair(pair), openedRow: opened };
  }
  if (mode.estimate) {
    const prefill = propertyPrefillFor(accounts);
    const mortgage = prefill.linkMortgage
      ? rows.find((a) => a.id === prefill.linkMortgage?.id)
      : undefined;
    if (mortgage) {
      const pair = { property: null, mortgage };
      const state = homeFormFromPair(pair);
      return {
        pair,
        state: { ...state, name: prefill.name, kind: prefill.subtype },
        openedRow: mortgage,
      };
    }
    return {
      pair: { property: null, mortgage: null },
      state: newHomeForm({ name: prefill.name, kind: prefill.subtype }),
      openedRow: null,
    };
  }
  return {
    pair: { property: null, mortgage: null },
    state: newHomeForm({ name: mode.name, hasMortgage: mode.withMortgage, kind: mode.subtype }),
    openedRow: null,
  };
}

export function useHomeForm({ mode, accounts, partnerMode, ...leave }: UseHomeFormInput) {
  const { onSaved, onDeleted, isLatest } = useLeaveWhileOpen(
    leave,
    mode.kind === "add" ? homeAddKey : null,
  );
  const blocked = mode.kind === "add" ? (mode.blocked ?? null) : null;
  // Whether a save of this opening may have landed without its answer saying so.
  const [unheard, setUnheard] = useState(false);
  const writes = useAccountWrites();
  const editing = mode.kind === "edit";
  const [start, setStart] = useState<Start>(() => homeStartFor(mode, accounts));
  const ukRules = useUkRules();
  const [form, setForm] = useState<HomeFormState>(start.state);
  const [requestKey, setRequestKey] = useState(() => Crypto.randomUUID());
  const [unread, setUnread] = useState<ReadonlySet<HomeFigureField>>(new Set());
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState<"saving" | "deleting" | null>(null);
  // The last save was refused with 412: a row changed somewhere else since the form read it.
  const [refused, setRefused] = useState(false);
  const [alert, setAlertState] = useState<string | null>(blocked);
  const [alertCount, setAlertCount] = useState(0);

  const setAlert = useCallback((message: string | null) => {
    setAlertState(message);
    if (message === null) {
      return;
    }
    setAlertCount((n) => n + 1);
    AccessibilityInfo.announceForAccessibility(message);
  }, []);

  const pair = start.pair;
  const rows = useMemo(() => asPairAccounts(accounts), [accounts]);
  const refusedBefore = start.refusedBefore === true;
  const unsettled = start.unsettled === true;
  // Null when no save from this form can be right, and it says to open it again.
  const pairToSave = useMemo(
    () =>
      homePairToSave({ pair, accounts: rows, current: form, refused, refusedBefore, unsettled }),
    [refused, refusedBefore, unsettled, pair, rows, form],
  );
  const cannotSave = pairToSave === null;
  // Which of the two refusals holds follows the form: switching a new mortgage off can save again.
  const refusal = cannotSave ? ACCOUNT_FORM.homeConflict : ACCOUNT_FORM.conflict;
  // Read out a moment later, once the accounts read again have reached the form, so only the
  // refusal that holds is heard, and only while it is the message shown.
  const showsRefusal = alert === ACCOUNT_FORM.conflict;
  useEffect(() => {
    if (!showsRefusal) {
      return;
    }
    const timer = setTimeout(() => AccessibilityInfo.announceForAccessibility(refusal), 100);
    return () => clearTimeout(timer);
  }, [showsRefusal, refusal, alertCount]);
  const choices = useMemo(
    () => (start.openedRow ? homePairChoices(start.openedRow, rows) : undefined),
    [start.openedRow, rows],
  );

  const problems = useMemo(() => homeFormProblems(pair, form), [pair, form]);
  const errors = useMemo(() => {
    if (!tried) {
      return {};
    }
    const out: Partial<Record<HomeFigureField | "name" | "mortgageName", string>> = {
      ...problems,
    };
    for (const key of unread) {
      out[key] = unreadMessages()[key];
    }
    return out;
  }, [tried, problems, unread]);

  const patch = useCallback((next: Partial<HomeFormState>) => {
    setForm((prev) => ({ ...prev, ...next }));
  }, []);

  /** A typed figure: its value as text, and whether the control could read what was typed. */
  const setFigure = useCallback(
    (
      key: Exclude<HomeFigureField, "sharePercent" | "mortgageSharePercent" | "fixedRateEndDate">,
      value: number | null,
      text: string,
    ) => {
      setForm((prev) => ({ ...prev, [key]: value === null ? "" : String(value) }));
      setUnread((prev) => {
        const next = new Set(prev);
        if (value === null && text.trim() !== "") {
          next.add(key);
        } else {
          next.delete(key);
        }
        return next;
      });
    },
    [],
  );

  const setShare = useCallback(
    (key: "sharePercent" | "mortgageSharePercent", value: number | null, text: string) => {
      setForm((prev) => ({ ...prev, [key]: value }));
      setUnread((prev) => {
        const next = new Set(prev);
        if (value === null && text.trim() !== "") {
          next.add(key);
        } else {
          next.delete(key);
        }
        return next;
      });
    },
    [],
  );

  const setDate = useCallback((next: { iso: string | null; blank: boolean }) => {
    setForm((prev) => ({ ...prev, fixedRateEndDate: next.iso ?? "" }));
    setUnread((prev) => {
      const out = new Set(prev);
      if (next.iso === null && !next.blank) {
        out.add("fixedRateEndDate");
      } else {
        out.delete("fixedRateEndDate");
      }
      return out;
    });
  }, []);

  /** A choice from the link select: the form opens that pair, from what is saved. */
  const choose = useCallback(
    (id: string) => {
      const opened = start.openedRow;
      if (!opened) {
        return;
      }
      const nextPair = homePairChoose(opened, rows, id);
      const state = homeFormFromPair(nextPair);
      // Another pair of rows: what was sent for the last one is no try at saving these. It may have
      // landed all the same, so the next save checks these rows' versions even with nothing changed.
      setRequestKey(Crypto.randomUUID());
      setStart((prev) => ({
        ...prev,
        pair: nextPair,
        state,
        unsettled: prev.unsettled || Boolean(prev.tries?.length && !refused),
        tries: [],
      }));
      setForm(state);
    },
    [start.openedRow, rows, refused],
  );

  /** Read out by the effect above, which knows whether another save can work. */
  const showRefusal = useCallback(() => {
    setAlertState(ACCOUNT_FORM.conflict);
    setAlertCount((n) => n + 1);
  }, []);

  const fail = useCallback(
    (result: Exclude<AccountWriteResult, { status: "saved" }>) => {
      if (result.status === "conflict") {
        setRefused(true);
        showRefusal();
      } else if (result.status === "failed") {
        setAlert(saveFailedMessage(result.kind));
      } else {
        setAlert(saveFailedMessage("client"));
      }
    },
    [setAlert, showRefusal],
  );

  const save = useCallback(async () => {
    if (busy) {
      return;
    }
    if (start.savedEarlier || blocked) {
      setAlert(blocked ?? ACCOUNT_FORM.savedEarlier);
      return;
    }
    if (!pairToSave) {
      // Shown and read out again, so a press is never met with silence.
      showRefusal();
      return;
    }
    const current = form;
    if (Object.keys(homeFormProblems(pair, current)).length > 0 || unread.size > 0) {
      setTried(true);
      setAlert(FIX_FIELDS);
      return;
    }
    setAlert(null);
    setRefused(false);
    // A save refused because a row changed wrote nothing, and nor did any before it.
    const tries = refused ? [] : (start.tries ?? []);
    const body = homeFormToSave({
      pair: pairToSave,
      opened: start.state,
      current,
      unsettled: unsettled || tries.length > 0,
    });
    if (!body) {
      onSaved();
      return;
    }
    setBusy("saving");
    setStart((prev) => ({
      ...prev,
      pair: pairToSave,
      refusedBefore: prev.refusedBefore || refused,
      tries: [...tries, { pair: pairToSave, body, state: current }],
    }));
    // An add keeps its key past this opening, until the person knows it landed.
    const adds = !pairToSave.property && !pairToSave.mortgage;
    const key = adds ? homeAddKey.current(() => Crypto.randomUUID()) : requestKey;
    const result = await writes.saveHomePair({
      body,
      current,
      tries,
      key: `${key}:home`,
    });
    setBusy(null);
    if (mayHaveSaved(result)) {
      setUnheard(true);
    }
    // Told only to the form open now: one opened since keeps the key, and finds out by saving.
    if (isLatest() && (result.status === "saved" || result.status === "savedEarlier")) {
      homeAddKey.used(key);
    }
    if (result.status === "saved") {
      onSaved();
    } else if (result.status === "savedEarlier") {
      setStart((prev) => ({ ...prev, savedEarlier: true }));
      setAlert(ACCOUNT_FORM.savedEarlier);
    } else {
      fail(result);
    }
  }, [
    busy,
    form,
    pair,
    pairToSave,
    refused,
    showRefusal,
    unread,
    unsettled,
    isLatest,
    start.state,
    start.tries,
    start.savedEarlier,
    blocked,
    requestKey,
    writes,
    onSaved,
    fail,
    setAlert,
  ]);

  const deletePlan = useMemo(() => homeDeletePlan(pair), [pair]);

  /** The form's Delete: the rows its question names, together. */
  const remove = useCallback(async () => {
    if (busy || !deletePlan) {
      return;
    }
    setBusy("deleting");
    setAlert(null);
    const ids = [
      ...(deletePlan.propertyId ? [deletePlan.propertyId] : []),
      ...deletePlan.mortgageIds,
    ];
    const result = await writes.removeHomePair(
      {
        ...(deletePlan.propertyId && { propertyId: deletePlan.propertyId }),
        ...(deletePlan.mortgageIds.length > 0 && { mortgageIds: deletePlan.mortgageIds }),
      },
      ids,
    );
    setBusy(null);
    if (result.status === "saved") {
      onDeleted();
    } else {
      fail(result);
    }
  }, [busy, deletePlan, writes, onDeleted, fail, setAlert]);

  /** "Delete the mortgage": the saved mortgage alone; the property stays. */
  const removeMortgage = useCallback(async () => {
    const mortgage = pair.mortgage;
    if (busy || !mortgage) {
      return;
    }
    setBusy("deleting");
    setAlert(null);
    const result = await writes.removeHomePair({ mortgageIds: [mortgage.id] }, [mortgage.id]);
    setBusy(null);
    if (result.status === "saved") {
      onSaved();
    } else {
      fail(result);
    }
  }, [busy, pair.mortgage, writes, onSaved, fail, setAlert]);

  const showsOwnership =
    partnerMode ||
    form.ownership === "joint" ||
    (form.splitOwnership && form.mortgageOwnership === "joint") ||
    pair.property?.ownership === "joint" ||
    pair.mortgage?.ownership === "joint";
  const shownAlert = showsRefusal
    ? refusal
    : alert === FIX_FIELDS && Object.keys(errors).length === 0
      ? null
      : alert;

  return {
    editing,
    form,
    /** Why a form this one changes to cannot save: a save from here has, or may have, landed. */
    blocks:
      blocked ??
      (start.savedEarlier ? ACCOUNT_FORM.savedEarlier : unheard ? ACCOUNT_FORM.saveUnheard : null),
    pair,
    choices,
    chosenId: choices?.side === "property" ? (pair.property?.id ?? "") : (pair.mortgage?.id ?? ""),
    errors,
    alert: shownAlert,
    alertCount,
    busy,
    showsOwnership,
    savedMortgage: pair.mortgage !== null,
    savedProperty: pair.property !== null,
    deletePlan,
    /** The line naming the property's other mortgages, each edited from its own row. */
    otherMortgagesNote: otherMortgagesNote(pair),
    deleteMortgageTitle: pair.mortgage ? deleteMortgageTitle(pair.mortgage) : null,
    /** The add form's type select, as the account form lists it. */
    typeOptions: accountFormTypeOptions(null, { ukRules }),
    patch,
    setFigure,
    setShare,
    setDate,
    choose,
    save,
    remove,
    removeMortgage,
  };
}

export type HomeForm = ReturnType<typeof useHomeForm>;

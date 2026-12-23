import { ACCOUNT_FORM, FIX_FIELDS, saveFailedMessage } from "@flump/copy/accountForms";
/**
 * The add and edit forms' state (E12 S8, plan 9.9b), as web's `AddEditAccountsDialog` holds it:
 * the typed values, what the form opened with (an edit sends only what changed), the mortgage link
 * and home value, and one idempotency key for an add, kept past the opening until the person
 * knows a save with it landed, so a retry after a timeout never adds a second copy. Every rule comes from the engine's shared form logic; this hook keeps
 * the state, says what needs changing and runs the save or the delete.
 */
import {
  accountFieldSet,
  accountFormFromSaved,
  accountAddKey,
  accountFormTypeOptions,
  ACCOUNT_FORM_TYPES,
  DEFAULT_JOINT_SHARE_PERCENT,
  describeJointLiabilityNotice,
  describeJointWholeValue,
  isOwedAccountType,
  mortgageLinkChoices,
  newAccountForm,
  propertyPrefillFor,
  resolveSharePercent,
  typeChangeFlipsSign,
  withAccountType,
  withPotStatus,
} from "@flump/finance-engine/account-form";
import type {
  AccountFormState,
  AccountOwnership,
  PropertyPrefill,
  SavedAccountForForm,
} from "@flump/finance-engine/account-form";
import * as Crypto from "expo-crypto";
import { useCallback, useMemo, useRef, useState } from "react";
import { AccessibilityInfo } from "react-native";
import { parseMoneyInput } from "../../components/CurrencyInput/CurrencyInput";
import { useUkRules } from "../../country/ukRules";
import { mayHaveSaved, useAccountWrites } from "../../data/accountWrites";
import type { AccountWriteResult } from "../../data/accountWrites";
import { amountProblem, buildAccountRequest, validateAccountForm } from "./accountFormModel";
import type { AccountFormErrors, AccountFormField } from "./accountFormModel";
import { useLeaveWhileOpen } from "./useLeaveWhileOpen";

/** An account as the list read it: the saved fields the form opens with, and its version. */
export type FormAccount = SavedAccountForForm & { id: string; updatedAt?: string | null };

export type AccountFormMode =
  | {
      kind: "add";
      estimate?: boolean;
      /** The type the form starts on (the Debt and Mortgage screens' add buttons, S11). */
      type?: AccountFormState["type"];
      /** The name typed before the type changed from "Home or property". */
      name?: string;
      /** A home or property's starting kind ("rental" from buy to let's add). */
      subtype?: "home" | "rental";
      /** Why this form cannot save: what the home form it replaced sent has, or may have, landed. */
      blocked?: string | null;
    }
  | { kind: "edit"; account: FormAccount };

export interface UseAccountFormInput {
  mode: AccountFormMode;
  /** Every account, for the mortgage's property choice and the estimate's prefill. */
  accounts: ReadonlyArray<FormAccount>;
  /** Web's partner mode: ownership shows on sole and new accounts too. */
  partnerMode: boolean;
  /** After a save that landed. `notice`: what saved but left something out (web's toast). */
  onSaved: (notice?: string) => void;
  /** After the account was deleted. */
  onDeleted: () => void;
}

const asText = (value: number | null): string => (value === null ? "" : String(value));

/** This form shows the pension's "Pot status", as web's Pension dialog (S12). */
const POT_STATUS = { potStatus: true } as const;

/** The add form's start: web's estimate prefill for "Add an estimate", else blank. */
function startFor(mode: AccountFormMode, prefill: PropertyPrefill | null): AccountFormState {
  if (mode.kind === "edit") {
    return accountFormFromSaved(mode.account, POT_STATUS);
  }
  if (!prefill) {
    return newAccountForm(
      { initialType: mode.type || undefined, initialName: mode.name || undefined },
      POT_STATUS,
    );
  }
  return newAccountForm(
    {
      initialName: prefill.name,
      initialType: "Property",
      initialSubtype: prefill.subtype,
      initialOwnership: prefill.ownership,
      initialSharePercent: prefill.sharePercent,
    },
    POT_STATUS,
  );
}

export function useAccountForm({ mode, accounts, partnerMode, ...leave }: UseAccountFormInput) {
  const { onSaved, onDeleted, isLatest } = useLeaveWhileOpen(
    leave,
    mode.kind === "add" ? accountAddKey : null,
  );
  const writes = useAccountWrites();
  const editing = mode.kind === "edit";
  const blocked = mode.kind === "add" ? (mode.blocked ?? null) : null;
  // Taken once, when the form opens, as web's dialog takes its props on opening.
  const [prefill] = useState<PropertyPrefill | null>(() =>
    mode.kind === "add" && mode.estimate ? propertyPrefillFor(accounts) : null,
  );
  const [opened] = useState<AccountFormState>(() => startFor(mode, prefill));
  const [form, setForm] = useState<AccountFormState>(opened);
  const balanceTextRef = useRef(opened.balance);
  const [requestKey] = useState(() => Crypto.randomUUID());
  // What the form held at each add sent with this opening's key, none of them known to have landed.
  const [tries, setTries] = useState<ReadonlyArray<AccountFormState>>([]);
  // An earlier add had landed and cannot be carried on from: the form has to be opened again.
  const [savedEarlier, setSavedEarlier] = useState(false);
  // Whether an add of this opening may have landed without its answer saying so.
  const [unheard, setUnheard] = useState(false);
  const [linkTouched, setLinkTouched] = useState(false);
  const [homeValue, setHomeValue] = useState<number | null>(null);
  const [unread, setUnread] = useState<ReadonlySet<AccountFormField>>(new Set());
  const [belowZero, setBelowZero] = useState<ReadonlySet<AccountFormField>>(new Set());
  /** Notes whether a minus was typed into a box that refuses one, so the form can say so. */
  const noteMinus = useCallback((key: AccountFormField, value: number | null, text: string) => {
    setBelowZero((prev) => {
      const next = new Set(prev);
      if (amountProblem(value, text) === "belowZero") {
        next.add(key);
      } else {
        next.delete(key);
      }
      return next;
    });
  }, []);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState<"saving" | "deleting" | null>(null);
  const [alert, setAlertState] = useState<string | null>(blocked);
  // Counts each alert shown, so the screen scrolls to it even when the words repeat.
  const [alertCount, setAlertCount] = useState(0);
  /**
   * Shows what went wrong at the top of the form and reads it out on both platforms: a live region
   * reaches Android only, and the Save button that caused it is at the bottom of a long form.
   */
  const setAlert = useCallback((message: string | null) => {
    setAlertState(message);
    if (message === null) {
      return;
    }
    setAlertCount((n) => n + 1);
    AccessibilityInfo.announceForAccessibility(message);
  }, []);

  const saved = mode.kind === "edit" ? mode.account : null;
  const ukRules = useUkRules();
  const fieldSet = accountFieldSet(form);
  const owed = isOwedAccountType(form.type);
  const startedJoint = saved?.ownership === "joint";
  // Web's rule: ownership shows where the account can be joint and partner mode is on, or the
  // account is already joint, or the form has made it joint.
  const showsJoint = fieldSet.joint && (partnerMode || startedJoint || form.ownership === "joint");
  const effectiveOwnership: AccountOwnership =
    fieldSet.joint && form.ownership === "joint" ? "joint" : "sole";
  const links = useMemo(
    () =>
      mortgageLinkChoices({
        state: form,
        accounts,
        savedLinkedAccountId: saved?.linkedAccountId ?? null,
        editing,
        linkTouched,
      }),
    [form, accounts, saved?.linkedAccountId, editing, linkTouched],
  );

  // Recompute field errors as the user edits values or switches account type, only after a refused save.
  const errors = useMemo<AccountFormErrors>(
    () =>
      tried
        ? validateAccountForm({
            state: form,
            editing,
            showsJoint,
            unread,
            belowZero,
            homeValue: links.showHomeValue ? homeValue : null,
          })
        : {},
    [tried, form, editing, showsJoint, unread, belowZero, links.showHomeValue, homeValue],
  );

  /** Sets one field that holds text or a choice. */
  const set = useCallback(
    <K extends keyof AccountFormState>(key: K, value: AccountFormState[K]) => {
      if (key === "balance") {
        balanceTextRef.current = String(value);
      }
      setForm((prev) => ({ ...prev, [key]: value }));
    },
    [],
  );

  /** The pension's pot status: marking it past clears the monthly amount, as web's dialog. */
  const setPotStatus = useCallback((isCurrent: boolean) => {
    setForm((prev) => withPotStatus(prev, isCurrent));
  }, []);

  /** A typed figure: its value as text, and whether the control could read what was typed. */
  const setFigure = useCallback(
    (key: AccountFormField & keyof AccountFormState, value: number | null, text: string) => {
      if (key === "balance") {
        balanceTextRef.current = text;
      }
      setForm((prev) => ({ ...prev, [key]: asText(value) }));
      noteMinus(key, value, text);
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
    [noteMinus],
  );

  /** A date: its ISO text, or blank, or unread while the boxes do not make a real date. */
  const setDate = useCallback(
    (
      key: "fixedRateEndDate" | "promoZeroPercentUntil",
      next: { iso: string | null; blank: boolean },
    ) => {
      setForm((prev) => ({ ...prev, [key]: next.iso ?? "" }));
      setUnread((prev) => {
        const out = new Set(prev);
        if (next.iso === null && !next.blank) {
          out.add(key);
        } else {
          out.delete(key);
        }
        return out;
      });
    },
    [],
  );

  const setShare = useCallback((value: number | null, text: string) => {
    setForm((prev) => ({ ...prev, sharePercent: value }));
    setUnread((prev) => {
      const next = new Set(prev);
      if (value === null && text.trim() !== "") {
        next.add("sharePercent");
      } else {
        next.delete("sharePercent");
      }
      return next;
    });
  }, []);

  const setHome = useCallback(
    (value: number | null, text: string) => {
      setHomeValue(value);
      noteMinus("homeValue", value, text);
      setUnread((prev) => {
        const next = new Set(prev);
        if (value === null && text.trim() !== "") {
          next.add("homeValue");
        } else {
          next.delete("homeValue");
        }
        return next;
      });
    },
    [noteMinus],
  );

  /**
   * A new type clears the kind (and an overdraft rate moving to or from Current), as web's select
   * does through the engine's `withAccountType`, which also re-derives the shown balance for the
   * new type's sign rule (500 owed on a card shows -500 on Current). A typed negative balance a debt refused is re-evaluated.
   */
  const setType = useCallback(
    (type: string) => {
      const allowsNegative = !isOwedAccountType(type);
      const reparsed = allowsNegative ? parseMoneyInput(balanceTextRef.current, true) : null;
      const next = withAccountType(form, type);
      const balance =
        allowsNegative && form.balance === "" && reparsed !== null
          ? asText(reparsed)
          : next.balance;
      if (balance !== form.balance) {
        balanceTextRef.current = balance;
      }
      setForm({ ...next, balance });
      if (allowsNegative && reparsed !== null) {
        setBelowZero((prev) => {
          if (!prev.has("balance")) {
            return prev;
          }
          const without = new Set(prev);
          without.delete("balance");
          return without;
        });
        setUnread((prev) => {
          if (!prev.has("balance")) {
            return prev;
          }
          const without = new Set(prev);
          without.delete("balance");
          return without;
        });
      }
    },
    [form],
  );

  const setOwnership = useCallback((ownership: AccountOwnership) => {
    setForm((prev) => ({
      ...prev,
      ownership,
      sharePercent: prev.sharePercent ?? DEFAULT_JOINT_SHARE_PERCENT,
    }));
  }, []);

  const chooseProperty = useCallback((id: string) => {
    setLinkTouched(true);
    setForm((prev) => ({ ...prev, linkedAccountId: id }));
  }, []);

  const fail = (result: Exclude<AccountWriteResult, { status: "saved" }>) => {
    if (result.status === "conflict") {
      setAlert(ACCOUNT_FORM.conflict);
    } else if (result.status === "failed") {
      setAlert(saveFailedMessage(result.kind));
    } else {
      setAlert(saveFailedMessage("client"));
    }
  };

  const save = useCallback(async () => {
    if (busy) {
      return;
    }
    if (savedEarlier || blocked) {
      setAlert(blocked ?? ACCOUNT_FORM.savedEarlier);
      return;
    }
    const found = validateAccountForm({
      state: form,
      editing,
      showsJoint,
      unread,
      belowZero,
      homeValue: links.showHomeValue ? homeValue : null,
    });
    if (Object.keys(found).length > 0) {
      setTried(true);
      setAlert(FIX_FIELDS);
      return;
    }
    setAlert(null);
    const request = buildAccountRequest({
      editing,
      opened,
      current: form,
      linkedAccountId: links.linkedAccountId,
      homeValue,
      showHomeValue: links.showHomeValue,
    });
    if (request.kind === "none") {
      onSaved();
      return;
    }
    setBusy("saving");
    // An add keeps its key past this opening, until the person knows it landed.
    const addKey = accountAddKey.current(() => Crypto.randomUUID());
    const current = { ...form, linkedAccountId: links.linkedAccountId };
    if (request.kind === "create") {
      setTries([...tries, current]);
    }
    const result =
      request.kind === "update" && saved
        ? await writes.update(saved.id, request.body, saved.updatedAt)
        : request.kind === "createWithProperty"
          ? await writes.createMortgageWithProperty(request.body, `${requestKey}:mortgage`)
          : await writes.saveNewAccount({ current, tries, key: `${addKey}:account` });
    if (mayHaveSaved(result)) {
      setUnheard(true);
    }
    const told = result.status === "saved" || result.status === "savedEarlier";
    // Told only to the form open now: one opened since keeps the key, and finds out by saving.
    if (request.kind === "create" && told && isLatest()) {
      accountAddKey.used(addKey);
    }
    if (result.status === "savedEarlier") {
      setBusy(null);
      setSavedEarlier(true);
      setAlert(ACCOUNT_FORM.savedEarlier);
      return;
    }
    if (result.status === "kept") {
      // Kept on this phone to send later (offline, or Flump could not be reached, the network up
      // or not): the page the form goes back to says so (`useKeptAccountNotice`), never "sent".
      setBusy(null);
      onSaved();
      return;
    }
    if (result.status !== "saved") {
      setBusy(null);
      fail(result);
      return;
    }
    // "Add an estimate" for a mortgage with no property: link the mortgage to the new one, at the
    // mortgage's version. The property is kept either way; a failed link says so.
    const link = prefill?.linkMortgage;
    if (!editing && link && form.type === "Property" && result.id) {
      const linked = await writes.update(link.id, { linkedAccountId: result.id }, link.updatedAt);
      setBusy(null);
      // A link kept on this phone to send later is linked once it is sent.
      onSaved(
        linked.status === "saved" || linked.status === "kept"
          ? undefined
          : ACCOUNT_FORM.mortgageNotLinked,
      );
      return;
    }
    setBusy(null);
    onSaved();
  }, [
    busy,
    form,
    editing,
    showsJoint,
    unread,
    belowZero,
    opened,
    links,
    homeValue,
    saved,
    writes,
    requestKey,
    tries,
    savedEarlier,
    blocked,
    isLatest,
    prefill,
    onSaved,
  ]);

  const remove = useCallback(async () => {
    if (busy || !saved) {
      return;
    }
    setBusy("deleting");
    setAlert(null);
    const result = await writes.remove(saved.id);
    setBusy(null);
    if (result.status === "saved") {
      onDeleted();
    } else {
      fail(result);
    }
  }, [busy, saved, writes, onDeleted]);

  const resolvedShare = resolveSharePercent(effectiveOwnership, form.sharePercent);
  const shownAlert = alert === FIX_FIELDS && Object.keys(errors).length === 0 ? null : alert;

  return {
    editing,
    form,
    /** Why a form this one changes to cannot save: a save from here has, or may have, landed. */
    blocks:
      blocked ??
      (savedEarlier ? ACCOUNT_FORM.savedEarlier : unheard ? ACCOUNT_FORM.saveUnheard : null),
    fieldSet,
    owed,
    showsJoint,
    links,
    homeValue,
    errors,
    alert: shownAlert,
    alertCount,
    busy,
    /** Web's note under ownership for a joint debt. */
    jointLiabilityNotice: describeJointLiabilityNotice({
      type: form.type,
      ownership: effectiveOwnership,
    }),
    /** Web's hint under the balance: a joint account's field holds the whole of it. */
    wholeBalanceHint: describeJointWholeValue(
      { type: form.type, ownership: effectiveOwnership, sharePercent: resolvedShare },
      owed ? "amount owed" : "balance",
    ),
    typeFlipsSign: editing && typeChangeFlipsSign(saved?.type, form.type),
    /**
     * The type select's options: the add form's types, on an edit too. Outside the UK the UK-only
     * ones are left out, unless the account is saved as one.
     */
    typeOptions: ACCOUNT_FORM_TYPES.filter((type) =>
      accountFormTypeOptions(saved?.type, { ukRules }).includes(type),
    ),
    /** The kind the account is saved as: always offered, whatever the country. */
    savedKind: saved?.accountSubtype,
    becomesSole: Boolean(startedJoint && !fieldSet.joint),
    set,
    setPotStatus,
    setFigure,
    setDate,
    setShare,
    setHome,
    setType,
    setOwnership,
    chooseProperty,
    save,
    remove,
  };
}

export type AccountForm = ReturnType<typeof useAccountForm>;

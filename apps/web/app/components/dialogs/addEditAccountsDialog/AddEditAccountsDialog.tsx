import {
  ACCOUNT_FORM,
  DELETE_ACCOUNT,
  FIELD_ERRORS,
  PAST_POT_MONTHLY,
} from "@flump/copy/accountForms";
import {
  ACCOUNT_FORM_TYPES,
  accountFieldSet,
  accountFormFromSaved,
  accountFormNeedsPlan,
  accountFormSections,
  accountFormToSend,
  accountAddKey,
  accountFormTypeOptions,
  accountFormValues,
  DEFAULT_JOINT_SHARE_PERCENT,
  deleteMortgageTitle,
  describeJointLiabilityNotice,
  describeJointWholeValue,
  HOME_FORM_COPY,
  HOME_FORM_TYPE,
  HOME_FORM_TYPE_LABEL,
  homeAddKey,
  homeDeletePlan,
  homeFormFromPair,
  homeFormProblems,
  homeFormToSave,
  homePairChoices,
  homePairChoose,
  homePairFor,
  homePairToSave,
  isHomeFormAccountType,
  MORTGAGE_REPAYMENT_OPTIONS,
  mortgageLinkChoices,
  newAccountForm,
  newHomeForm,
  otherMortgagesNote,
  STUDENT_LOAN_PLAN_OPTIONS,
  typeChangeFlipsSign,
  withAccountType,
  withPotStatus,
} from "@flump/finance-engine";
import type {
  AccountFormPrefill,
  AccountFormSectionId,
  AccountFormState,
  AccountOwnership,
  AddKey,
  HomeFormState,
  HomeFormTry,
  HomeKind,
  HomePair,
  HomePairAccount,
  SavedAccountForForm,
} from "@flump/finance-engine";
import { accountKindOptions } from "@flump/finance-engine/account-form";
import { Pencil } from "@flump/icons/web";
import {
  Button,
  CurrencyInput,
  controlProps,
  DatePicker,
  Dialog,
  FormField,
  Icon,
  InfoTip,
  PercentInput,
  RadioCardGroup,
  Select,
  TextInput,
  useOptionalToast,
  WholeNumberInput,
} from "@repo/ui";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FC } from "react";
import { useFetcher, useLoaderData } from "react-router";
import { AccountTypeEnum, isLiabilityType } from "~/containers/accounts/utils";
import type { AccountType } from "~/containers/accounts/utils";
import type { AccountListPage } from "~/features/accounts/accountWayBack";
import { TYPE_LABEL } from "~/features/accounts/components/AccountsGroupList/AccountsGroupList";
import { ChildMoneyField } from "~/features/accounts/components/ChildMoneyField/ChildMoneyField";
import { HomeFormFields } from "~/features/accounts/components/HomeFormFields/HomeFormFields";
import { JointOwnershipFields } from "~/features/accounts/components/JointOwnershipFields/JointOwnershipFields";
import { useFetcherOutcome } from "~/features/feedback/hooks/useFetcherOutcome";
import { HomeEquityLine } from "~/features/mortgage/components/HomeEquityLine/HomeEquityLine";
import { useFormCheck } from "~/hooks/useFormCheck";
import { useRolloutFeatures } from "~/hooks/useRolloutFeatures";
import { useUkRules } from "~/hooks/useUkRules";
import type { loader } from "~/routes/app.accounts._index";
import { CONFLICT_MESSAGE, versionField } from "~/services/conflict";
import type { NotSaved } from "~/services/settled-save.server";
import { kindOptionsFor } from "~/utils/buyToLetOffers";
import { isFeatureOn } from "~/utils/rollout";
import {
  deleteConsequence,
  fieldPair,
  formSection,
  formSectionLegend,
  jointNotice,
  saveError,
  sectionStack,
} from "./AddEditAccountsDialog.styles";

const { PROPERTY } = AccountTypeEnum;
const studentLoanPlans = [
  { value: "", label: ACCOUNT_FORM.choosePlan },
  ...STUDENT_LOAN_PLAN_OPTIONS,
];

/** Hidden copy of the property value's info text, named in that field's aria-describedby. */
const HOME_VALUE_NOTE_ID = "account-home-value-note";

/**
 * A fresh id for one opening of the dialog (the idempotency key's prefix). Always from the Web
 * Crypto random source: `randomUUID` where the page is a secure context, else 16 bytes from
 * `getRandomValues`, which works in any context.
 */
const newRequestId = (): string => {
  if (typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
};

type AccountOption = SavedAccountForForm;

/** No row saved yet: an add. */
const NO_PAIR: HomePair = { property: null, mortgage: null };

/** What the combined home form opens with: the pair, its state and the row the link select is for. */
interface HomeStart {
  pair: HomePair;
  state: HomeFormState;
  /** A save was refused as changed somewhere else since the form opened. */
  refusedBefore?: boolean;
  /** The saves sent with this form's key, none of them known to have landed. */
  tries?: ReadonlyArray<HomeFormTry>;
  /** Another pair was chosen after a save of the last one whose answer was lost. */
  unsettled?: boolean;
  /** The saved row the form opened on (an edit, or the mortgage "Add an estimate" adds to). */
  openedRow: HomePairAccount | null;
}

const homeKindOf = (subtype: string | undefined): HomeKind | undefined =>
  subtype === "home" || subtype === "rental" ? subtype : undefined;

/** Whether an action's answer says that the save did not go through. */
const isNotSaved = (answer: unknown): answer is NotSaved =>
  typeof answer === "object" && answer !== null && "success" in answer && answer.success === false;

const isSavedEarlier = (answer: unknown): boolean =>
  isNotSaved(answer) && answer.savedEarlier === true;

/** The saved rows as the page holds them now, the one being edited first and from its own read. */
const savedRows = (
  selected: AccountOption,
  accounts: ReadonlyArray<AccountOption>,
): Array<HomePairAccount> =>
  [selected, ...accounts.filter((a) => a.id !== selected.id)].filter((a): a is HomePairAccount =>
    Boolean(a.id),
  );

/**
 * The combined home form's start (owner, 10 December 2026: "Two rows, one form"). An edit of a
 * Property or Mortgage row opens its pair. An add for a mortgage ("Add an estimate", JO-6) opens
 * that mortgage's pair, so saving adds the property linked to it; any other add is a new pair,
 * with the mortgage switched on when it was asked for as a Mortgage.
 */
const homeStartFor = (input: {
  editing: boolean;
  selected: AccountOption;
  accounts: ReadonlyArray<AccountOption>;
  prefill: AccountFormPrefill;
  linkMortgageId?: string;
}): HomeStart => {
  const { editing, selected, accounts, prefill, linkMortgageId } = input;
  const rows = savedRows(selected, accounts);
  if (editing && selected.id) {
    const opened = { ...selected, id: selected.id } as HomePairAccount;
    const pair = homePairFor(opened, rows);
    return { pair, state: homeFormFromPair(pair), openedRow: opened };
  }
  const mortgage = linkMortgageId ? rows.find((a) => a.id === linkMortgageId) : undefined;
  if (mortgage) {
    const pair = { property: null, mortgage };
    const state = homeFormFromPair(pair);
    return {
      pair,
      state: {
        ...state,
        name: prefill.initialName || state.name,
        kind: homeKindOf(prefill.initialSubtype) ?? state.kind,
      },
      openedRow: mortgage,
    };
  }
  return {
    pair: NO_PAIR,
    state: newHomeForm({
      name: prefill.initialName,
      kind: homeKindOf(prefill.initialSubtype),
      ownership: prefill.initialOwnership,
      sharePercent: prefill.initialSharePercent,
      hasMortgage: prefill.initialType === "Mortgage",
    }),
    openedRow: null,
  };
};

/** A mortgage the new property is for: after the property saves, the action links them. */
interface LinkMortgageTarget {
  id: string;
  /** The mortgage's version, so the link never overwrites a change made elsewhere. */
  updatedAt?: string;
}

interface AddEditAccountsDialogBtnProp {
  accountId?: string;
  /**
   * The saved account to edit, as stored. Wins over the accounts list from the loader, which only
   * the accounts index route returns (the account detail route returns one account).
   */
  account?: AccountOption;
  isEditAccount?: boolean;
  btnSize?: "sm" | "md" | "lg" | "icon";
  isIconButton?: boolean;
  /** Style of the text button. The page's one primary action passes "primary" (E16 P7.4). */
  variant?: "primary" | "outline";
  /**
   * A link the text button follows before the page has hydrated (#701), for example
   * "/app/accounts?add=1"; the page then opens the dialog with `defaultOpen`. Once hydrated the
   * click opens the dialog in place.
   */
  fallbackHref?: string;
  /** Open on first render (the page was reached through `fallbackHref`). */
  defaultOpen?: boolean;
  /** Pre-selected type when opening in add mode (e.g. "Property" for "Add an estimate"). */
  initialType?: AccountType;
  /** Pre-filled name when opening in add mode (e.g. "Home (your estimate)"). */
  initialName?: string;
  /** Pre-selected kind when opening in add mode (e.g. "home" or "rental" for a property). */
  initialSubtype?: string;
  /** Suggested ownership and share in add mode (a mortgage's, for its property: decision 14 B). */
  initialOwnership?: AccountOwnership;
  initialSharePercent?: number | null;
  /** Add mode: the mortgage to link the new property to once it is saved (JO-6). */
  linkMortgage?: LinkMortgageTarget;
  /** Increment to programmatically open the add dialog (e.g. clicking "Add an estimate" while on /app/accounts). */
  openRequestKey?: number;
  /** Show sole/joint ownership and share controls for sole/new accounts (profile preference). */
  partnerMode?: boolean;
  /**
   * Where the form posts. Left out, the current route's action (Accounts and an account's page);
   * an area adding its own account in place (Mortgage) posts to `ACCOUNTS_ACTION`.
   */
  action?: string;
  /**
   * False when the page draws its own Add account button (a `PageAction`) and opens the dialog
   * with `openRequestKey` or `defaultOpen`: only the dialog renders here.
   */
  showTrigger?: boolean;
  /**
   * Offer buy to let kinds (a rental property, a buy to let mortgage) for a new row: the landlord
   * switch is on (`offersBuyToLet`, owner 16 Dec 2026). A row saved as buy to let keeps its kind.
   */
  offersBuyToLet?: boolean;
  /** Edit: the list the account was opened from, where a delete goes back to. Accounts if not. */
  listPage?: AccountListPage;
}

/** The form shows a pension's "Pot status", as the phone's does. */
const POT_STATUS = { potStatus: true } as const;

type FormState = AccountFormState;
type Prefill = AccountFormPrefill;

/**
 * Add or edit an account by hand. Bank connection is deferred (owner ruling), so the dialog is a
 * single manual form: it shows no bank tab or token form, whatever the bank connection flag says.
 * The fields follow the account type's field set (`accountFieldSet`), the same set the Savings,
 * Debt and Pension dialogs show. An edit sends only the fields the user changed.
 * Delete never stacks a second modal (STYLE-GUIDE 12.3): the Edit dialog's content becomes the
 * confirmation (question, consequence, Cancel then "Delete {name}"), and Cancel goes back to the
 * form.
 */
const AddEditAccountsDialogBtn: FC<AddEditAccountsDialogBtnProp> = ({
  accountId,
  account,
  btnSize = "md",
  isEditAccount,
  isIconButton = false,
  variant = "outline",
  fallbackHref,
  defaultOpen = false,
  initialType,
  initialName,
  initialSubtype,
  initialOwnership,
  initialSharePercent,
  linkMortgage,
  openRequestKey = 0,
  partnerMode = false,
  action,
  showTrigger = true,
  offersBuyToLet: landlordOn = false,
  listPage,
}) => {
  const { accounts = [] }: { accounts?: Array<AccountOption> } =
    useLoaderData<typeof loader>() ?? {};
  const fetcher = useFetcher();
  const ukRules = useUkRules();
  const features = useRolloutFeatures();
  const [modalOpen, setModalOpen] = useState(defaultOpen);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);
  const { formRef, check, shown, reset: resetCheck } = useFormCheck();
  // Add a mortgage only: the property's value, sent as `homeValue` so the action adds the
  // property too, linked to the mortgage.
  const [homeValue, setHomeValue] = useState<number | null>(null);
  // Add a mortgage only: whether the user chose from the link select (else one match preselects).
  const [linkTouched, setLinkTouched] = useState(false);
  // A new id each time the dialog opens, sent with an add. The action keys its saves from it, so
  // pressing Save again after a timeout that did save replays the save instead of adding twice.
  const [requestId, setRequestId] = useState(newRequestId);
  const toastApi = useOptionalToast();
  const accountName = (account ?? accounts.find((option) => option.id === accountId))?.name;
  const deleteButtonRef = useRef<HTMLButtonElement>(null);
  const cancelDeleteRef = useRef<HTMLButtonElement>(null);
  // Focus follows the swap: Cancel when the question shows (Enter never deletes by accident), and
  // back to Delete when the form returns.
  const confirmShown = useRef(false);
  useEffect(() => {
    if (confirmDeleteOpen) {
      confirmShown.current = true;
      cancelDeleteRef.current?.focus();
    } else if (confirmShown.current) {
      confirmShown.current = false;
      deleteButtonRef.current?.focus();
    }
  }, [confirmDeleteOpen]);
  const editLabel = accountName
    ? `${ACCOUNT_FORM.editTitle}: ${accountName}`
    : ACCOUNT_FORM.editTitle;

  const handleCloseModal = useCallback(() => {
    setModalOpen(false);
    setConfirmDeleteOpen(false);
  }, []);

  const selectedAccount: AccountOption = useMemo(
    () => account ?? accounts?.find((option) => option.id === accountId),
    [account, accounts, accountId],
  ) ?? { name: "", type: ACCOUNT_FORM_TYPES[0], balance: undefined, studentLoanPlan: null };

  const prefill: Prefill = {
    initialName,
    initialType,
    initialSubtype,
    initialOwnership,
    initialSharePercent,
  };
  // An add asked for as a Mortgage opens the "Home or property" entry with the mortgage on.
  const addPrefill: Prefill =
    prefill.initialType === "Mortgage" ? { ...prefill, initialType: HOME_FORM_TYPE } : prefill;
  const [formInput, setFormInput] = useState<FormState>(() =>
    isEditAccount
      ? accountFormFromSaved(selectedAccount, POT_STATUS)
      : newAccountForm(addPrefill, POT_STATUS),
  );
  const homeStart = (): HomeStart =>
    homeStartFor({
      editing: Boolean(isEditAccount),
      selected: selectedAccount,
      accounts,
      prefill,
      linkMortgageId: linkMortgage?.id,
    });
  // The combined home form's pair, state and what it opened with (an edit sends only changes).
  const [homeStartState, setHomeStartState] = useState<HomeStart>(homeStart);
  const [home, setHome] = useState<HomeFormState>(homeStartState.state);
  // A save that went through but left something out (the link to a mortgage, say) answers with a
  // `notice`: the dialog closes, since what saved is kept, and the notice shows.
  const handleSaved = useCallback(() => {
    const notice = (fetcher.data as { notice?: unknown } | undefined)?.notice;
    if (typeof notice === "string" && notice !== "") {
      toastApi?.toast({ title: notice });
    }
    handleCloseModal();
  }, [fetcher.data, toastApi, handleCloseModal]);

  // An earlier save, whose answer was lost, had landed and cannot be carried on from: the form has
  // to be opened again.
  const [savedEarlier, setSavedEarlier] = useState(false);
  // An add whose type was changed to or from a home after a save that may have landed. The two are
  // saved by different routes, so neither can find out about the other's.
  const [unheard, setUnheard] = useState(false);
  // An add's earlier saves with this opening's key, none of them known to have landed.
  const [addTries, setAddTries] = useState<ReadonlyArray<FormState>>([]);
  // Whether a save of this opening may have landed without its answer saying so.
  const [mayHaveSaved, setMayHaveSaved] = useState(false);
  const handleNotSaved = (answer: unknown) => {
    if (!isNotSaved(answer) || !answer.refused) {
      setMayHaveSaved(true);
    }
    if (isSavedEarlier(answer)) {
      setSavedEarlier(true);
    }
  };

  // An add that landed spends its key, also when the form was closed before the answer came.
  const sentAdd = useRef<{ from: AddKey; key: string; before: unknown } | null>(null);
  useEffect(() => {
    const sent = sentAdd.current;
    if (!sent || fetcher.state !== "idle" || fetcher.data === sent.before) {
      return;
    }
    sentAdd.current = null;
    if (!isNotSaved(fetcher.data) || isSavedEarlier(fetcher.data)) {
      sent.from.used(sent.key);
    }
  }, [fetcher.state, fetcher.data]);

  // Create, edit and delete keep the modal open until the action answers; only a success closes it.
  const saveOutcome = useFetcherOutcome(fetcher, {
    onSuccess: handleSaved,
    onFailure: handleNotSaved,
  });
  const deleteOutcome = useFetcherOutcome(fetcher, { onSuccess: handleCloseModal });
  const { dismiss: dismissSave } = saveOutcome;
  const { dismiss: dismissDelete } = deleteOutcome;

  const handleDismiss = useCallback(() => {
    handleCloseModal();
    dismissSave();
    dismissDelete();
  }, [handleCloseModal, dismissSave, dismissDelete]);

  const [homeErrors, setHomeErrors] = useState<Partial<Record<"name" | "mortgageName", string>>>(
    {},
  );
  const [confirmDeleteMortgage, setConfirmDeleteMortgage] = useState(false);
  // What the form opened with, so an edit sends only what the user changed (CH-3, slice 4): a
  // re-posted balance writes a current-month history row, which counts as a recorded month.
  const [opened, setOpened] = useState<FormState>(formInput);

  const resetForOpen = useCallback(
    (state: FormState, start?: HomeStart) => {
      // An answer still to come is not told in this opening, so its key stays used until it is.
      sentAdd.current = null;
      setSavedEarlier(false);
      setUnheard(false);
      setMayHaveSaved(false);
      setAddTries([]);
      if (start) {
        setHomeStartState(start);
        setHome(start.state);
      }
      setHomeErrors({});
      setConfirmDeleteMortgage(false);
      setPlanError(null);
      resetCheck();
      setHomeValue(null);
      setLinkTouched(false);
      setRequestId(newRequestId());
      dismissSave();
      dismissDelete();
      setOpened(state);
      setFormInput(state);
      setModalOpen(true);
    },
    [dismissSave, dismissDelete, resetCheck],
  );

  // The latest prefill, read when a new open request arrives. The effect is keyed on the request
  // alone, so a parent re-render with new props never reopens or resets the dialog.
  const reopenWith = useRef({ isEditAccount, addPrefill, resetForOpen, homeStart });
  reopenWith.current = { isEditAccount, addPrefill, resetForOpen, homeStart };
  useEffect(() => {
    const latest = reopenWith.current;
    if (openRequestKey > 0 && !latest.isEditAccount) {
      latest.resetForOpen(newAccountForm(latest.addPrefill, POT_STATUS), latest.homeStart());
    }
  }, [openRequestKey]);

  const handleOpenModal = (e: { stopPropagation: () => void }) => {
    e.stopPropagation();
    resetForOpen(
      isEditAccount
        ? accountFormFromSaved(selectedAccount, POT_STATUS)
        : newAccountForm(addPrefill, POT_STATUS),
      homeStart(),
    );
  };

  const update = useCallback(<K extends keyof FormState>(key: K, value: FormState[K]) => {
    setFormInput((prev) => ({ ...prev, [key]: value }));
  }, []);
  const asText = (value: number | null): string => (value === null ? "" : String(value));

  const accountType = formInput.type;
  const fieldSet = accountFieldSet({
    type: accountType,
    name: formInput.name,
    accountSubtype: formInput.accountSubtype,
  });
  const pastPot = fieldSet.potStatus !== null && formInput.isCurrent === false;
  const values = accountFormValues(formInput);
  // accountFormValues always writes "joint" or "sole" here.
  const effectiveOwnership: AccountOwnership = values.ownership === "joint" ? "joint" : "sole";
  const resolvedShare = values.sharePercent === "" ? null : Number(values.sharePercent);

  // The properties a mortgage can be on, the one preselected, and whether the home value is asked
  // instead (adding a mortgage with no property to link adds both together, linked).
  const {
    linkable: linkableProperties,
    showHomeValue,
    showLinkSelect,
    linkedAccountId,
    propertyIsRental,
  } = mortgageLinkChoices({
    state: formInput,
    accounts,
    savedLinkedAccountId: selectedAccount.linkedAccountId,
    editing: Boolean(isEditAccount),
    linkTouched,
  });
  // The typed balance for the equity line; empty, not a number or below 0 counts as none.
  const typedOwed = formInput.balance === "" ? null : Number(formInput.balance);
  const equityOwed =
    typedOwed !== null && Number.isFinite(typedOwed) && typedOwed >= 0 ? typedOwed : null;

  // The combined home form: a saved Property or Mortgage row, or an add of "Home or property".
  const homeMode = isEditAccount
    ? isHomeFormAccountType(selectedAccount.type)
    : formInput.type === HOME_FORM_TYPE;
  const homePair = homeStartState.pair;

  // Null when no save from this form can be right, and it says to open it again.
  const homeRefused = saveOutcome.error === CONFLICT_MESSAGE;
  const nextHomePair = homeMode
    ? homePairToSave({
        pair: homePair,
        accounts: savedRows(selectedAccount, accounts),
        current: home,
        refused: homeRefused,
        refusedBefore: homeStartState.refusedBefore === true,
        unsettled: homeStartState.unsettled === true,
      })
    : homePair;
  const saveBlocked = !nextHomePair || savedEarlier || unheard;
  const saveErrorText =
    unheard && !savedEarlier
      ? ACCOUNT_FORM.saveUnheard
      : nextHomePair
        ? saveOutcome.error
        : ACCOUNT_FORM.homeConflict;

  const onSaveHome = () => {
    const problems = homeFormProblems(homePair, home);
    setHomeErrors(problems);
    if (Object.keys(problems).length > 0) {
      check();
      return;
    }
    if (!nextHomePair) {
      return;
    }
    // A save refused because a row changed wrote nothing, and nor did any before it.
    const tries = homeRefused ? [] : (homeStartState.tries ?? []);
    const body = homeFormToSave({
      pair: nextHomePair,
      opened: homeStartState.state,
      current: home,
      unsettled: tries.length > 0 || homeStartState.unsettled === true,
    });
    if (!body) {
      handleCloseModal();
      return;
    }
    // An add keeps its key past this opening, until the person knows it landed.
    const adds = !nextHomePair.property && !nextHomePair.mortgage;
    const homeKey = adds ? homeAddKey.current(newRequestId) : requestId;
    setHomeStartState((prev) => ({
      ...prev,
      pair: nextHomePair,
      refusedBefore: prev.refusedBefore || homeRefused,
      tries: [...tries, { pair: nextHomePair, body, state: home }],
    }));
    sentAdd.current = adds ? { from: homeAddKey, key: homeKey, before: fetcher.data } : null;
    saveOutcome.begin();
    void fetcher.submit(
      {
        intent: "saveHome",
        requestId: homeKey,
        payload: JSON.stringify({ kind: "savePair", body }),
        current: JSON.stringify(home),
        tries: JSON.stringify(tries),
      },
      { method: "POST", action },
    );
  };

  // The one thing no account is saved without. An empty balance is left out and saves as none.
  const nameProblem = formInput.name.trim() === "" ? FIELD_ERRORS.name : undefined;

  const onSave = () => {
    if (saveBlocked) {
      return;
    }
    if (homeMode) {
      onSaveHome();
      return;
    }
    sentAdd.current = null;
    const needsPlan = accountFormNeedsPlan(formInput);
    if (needsPlan) {
      setPlanError(ACCOUNT_FORM.planRequired);
    }
    if (needsPlan || nameProblem) {
      check();
      return;
    }
    // An edit sends what changed; an add sends the fields its type shows (the engine's rule).
    const toSend = accountFormToSend({
      editing: Boolean(isEditAccount),
      opened,
      current: formInput,
      linkedAccountId,
    });
    const addKey = accountAddKey.current(newRequestId);
    if (!isEditAccount) {
      setAddTries([...addTries, formInput]);
      sentAdd.current = { from: accountAddKey, key: addKey, before: fetcher.data };
    }
    saveOutcome.begin();
    void fetcher.submit(
      {
        ...(isEditAccount
          ? {
              intent: "update",
              accountId: accountId || "",
              ...versionField(account ?? accounts.find((option) => option.id === accountId)),
            }
          : {
              intent: "create",
              requestId: addKey,
              current: JSON.stringify(formInput),
              tries: JSON.stringify(addTries),
            }),
        ...toSend,
        ...(showHomeValue &&
          homeValue !== null &&
          homeValue > 0 && { homeValue: String(homeValue) }),
        ...(!isEditAccount &&
          linkMortgage &&
          accountType === PROPERTY && {
            linkMortgageId: linkMortgage.id,
            ...versionField(linkMortgage, "linkMortgageVersion"),
          }),
      },
      { method: "POST", action },
    );
  };

  const homeDelete = homeDeletePlan(
    homePair.property || homePair.mortgage
      ? homePair
      : { property: null, mortgage: { ...selectedAccount, id: accountId || "" } },
  );
  const handleConfirmRemoveAccount = useCallback(() => {
    deleteOutcome.begin();
    if (homeMode) {
      // The form's Delete removes the pair it shows, in one transaction, as its question says.
      void fetcher.submit(
        {
          intent: "deleteHome",
          ...(listPage && { accountListPage: listPage }),
          // An empty id is not sent on (home-pair.server.ts).
          ...(confirmDeleteMortgage
            ? { propertyId: "", mortgageIds: homePair.mortgage?.id ?? "" }
            : {
                propertyId: homeDelete?.propertyId ?? "",
                // Every mortgage the question named, comma separated.
                mortgageIds: homeDelete?.mortgageIds.join(",") ?? "",
              }),
        },
        { method: "POST", action },
      );
      return;
    }
    void fetcher.submit(
      {
        intent: "delete",
        accountId: accountId || "",
        ...(listPage && { accountListPage: listPage }),
      },
      { method: "POST", action },
    );
  }, [
    accountId,
    action,
    fetcher,
    deleteOutcome.begin,
    homeMode,
    confirmDeleteMortgage,
    homePair.mortgage?.id,
    homeDelete?.propertyId,
    homeDelete?.mortgageIds,
    listPage,
  ]);

  const cancelDelete = useCallback(() => {
    if (deleteOutcome.pending) {
      return;
    }
    setConfirmDeleteOpen(false);
    setConfirmDeleteMortgage(false);
    dismissDelete();
  }, [deleteOutcome.pending, dismissDelete]);

  const isConfirmDisabled = saveOutcome.pending || deleteOutcome.pending;
  const deleteName = selectedAccount.name || DELETE_ACCOUNT.fallbackName;
  const confirming = Boolean(isEditAccount && confirmDeleteOpen);
  // The question's words: the account's, or for the home form the rows it deletes, by name.
  const confirmWords =
    homeMode && confirmDeleteMortgage && homePair.mortgage
      ? {
          title: deleteMortgageTitle(homePair.mortgage),
          body: HOME_FORM_COPY.deleteMortgageBody,
          confirm: HOME_FORM_COPY.deleteMortgageConfirm,
        }
      : homeMode && homeDelete
        ? { title: homeDelete.title, body: homeDelete.body, confirm: homeDelete.confirmLabel }
        : {
            title: DELETE_ACCOUNT.title(deleteName),
            body: DELETE_ACCOUNT.consequence,
            confirm: DELETE_ACCOUNT.confirm(deleteName),
          };
  const isLiability = isLiabilityType(accountType);
  const jointLiabilityNotice = describeJointLiabilityNotice({
    type: accountType,
    ownership: effectiveOwnership,
  });
  // A joint account's balance field holds the whole balance, and says so (decision 9 A).
  const wholeBalanceHint = describeJointWholeValue(
    { type: accountType, ownership: effectiveOwnership, sharePercent: resolvedShare },
    isLiability ? "amount owed" : "balance",
  );
  // A debt changed to a type that cannot be overdrawn turns positive, past months too (CH-4).
  const typeFlipsSign = isEditAccount && typeChangeFlipsSign(selectedAccount.type, accountType);
  // A saved joint account edited into an ISA or pension is saved as sole: say so (E34).
  const startedJoint = isEditAccount && selectedAccount.ownership === "joint";
  const becomesSole = startedJoint && !fieldSet.joint;
  const showsJoint =
    fieldSet.joint && (partnerMode || startedJoint || formInput.ownership === "joint");
  // The titled groups the fields sit in, shared with the mobile form; an empty one is not listed.
  const sections = accountFormSections({
    type: accountType,
    showsOwnership: showsJoint || becomesSole,
    showsProperty: showLinkSelect || showHomeValue,
  });
  const headingOf = (id: AccountFormSectionId): string | undefined =>
    sections.find((section) => section.id === id)?.heading;

  // The type select, which the combined home form also shows on an add.
  const typeSelectField = (
    <FormField label={ACCOUNT_FORM.accountType}>
      {(field) => (
        <Select
          {...controlProps(field)}
          name="type"
          // An edit also lists Mortgage, so another debt can still become one.
          options={accountFormTypeOptions(isEditAccount ? selectedAccount.type : null, {
            ukRules,
            mortgageOpen: isFeatureOn(features, "mortgage"),
          }).map((type) => ({
            value: type,
            // The add form's one entry for a home, with or without its mortgage.
            label:
              !isEditAccount && type === HOME_FORM_TYPE
                ? HOME_FORM_TYPE_LABEL
                : (TYPE_LABEL[type] ?? type),
          }))}
          value={accountType ?? ""}
          onChange={(e) => changeType(e.target.value)}
        />
      )}
    </FormField>
  );

  // Changing the type of an add: "Home or property" opens the combined form with the name kept.
  const changeType = (type: string) => {
    if (!isEditAccount && (formInput.type === HOME_FORM_TYPE) !== (type === HOME_FORM_TYPE)) {
      setUnheard(unheard || mayHaveSaved || saveOutcome.pending);
    }
    if (!isEditAccount && type === HOME_FORM_TYPE && formInput.type !== HOME_FORM_TYPE) {
      const start = homeStart();
      setHomeStartState(start);
      setHome({ ...start.state, name: formInput.name || start.state.name });
    }
    if (!isEditAccount && formInput.type === HOME_FORM_TYPE && type !== HOME_FORM_TYPE) {
      setFormInput((prev) => withAccountType({ ...prev, name: home.name }, type));
      return;
    }
    setFormInput((prev) => withAccountType(prev, type));
  };

  // Ownership on the home form: the account form's rule, with either saved row joint counting.
  const homeShowsOwnership =
    partnerMode ||
    home.ownership === "joint" ||
    (home.splitOwnership && home.mortgageOwnership === "joint") ||
    homePair.property?.ownership === "joint" ||
    homePair.mortgage?.ownership === "joint";
  const homeChoices = homeStartState.openedRow
    ? homePairChoices(
        homeStartState.openedRow,
        accounts.filter((a): a is HomePairAccount => Boolean(a.id)),
      )
    : undefined;
  const chooseHomePair = (id: string) => {
    const opened = homeStartState.openedRow;
    if (!opened) {
      return;
    }
    const pair = homePairChoose(
      opened,
      accounts.filter((a): a is HomePairAccount => Boolean(a.id)),
      id,
    );
    const state = homeFormFromPair(pair);
    // Another pair of rows: what was sent for the last one is no try at saving these. It may have
    // landed all the same, so the next save checks these rows' versions even with nothing changed.
    setRequestId(newRequestId());
    setHomeStartState((prev) => ({
      ...prev,
      pair,
      state,
      unsettled: prev.unsettled || Boolean(prev.tries?.length && !homeRefused),
      tries: [],
    }));
    setHome(state);
  };

  return (
    <>
      {!showTrigger ? null : isIconButton ? (
        <Button aria-label={editLabel} size="icon" variant="ghost" onClick={handleOpenModal}>
          <Icon icon={Pencil} size="sm" stamp="small" />
        </Button>
      ) : fallbackHref ? (
        // A real link, so a click before hydration still reaches the add flow (#701).
        <Button asChild size={btnSize === "icon" ? "md" : btnSize} variant={variant}>
          <a
            data-testid="add-account-link"
            href={fallbackHref}
            id="add-account-link"
            onClick={(e) => {
              e.preventDefault();
              handleOpenModal(e);
            }}
          >
            {isEditAccount ? ACCOUNT_FORM.edit : ACCOUNT_FORM.addTitle}
          </a>
        </Button>
      ) : (
        <Button
          size={btnSize === "icon" ? "md" : btnSize}
          variant={variant}
          onClick={handleOpenModal}
        >
          {isEditAccount ? ACCOUNT_FORM.edit : ACCOUNT_FORM.addTitle}
        </Button>
      )}
      <Dialog
        footerLeading={
          isEditAccount && !confirming ? (
            // Delete as a quiet destructive action (the shared subtle danger button). It opens
            // the confirmation; it never deletes itself.
            <Button
              ref={deleteButtonRef}
              type="button"
              variant="dangerSubtle"
              onClick={(e: React.MouseEvent) => {
                e.stopPropagation();
                dismissDelete();
                setConfirmDeleteOpen(true);
              }}
            >
              {ACCOUNT_FORM.delete}
            </Button>
          ) : null
        }
        footer={
          confirming ? (
            <>
              <Button
                disabled={deleteOutcome.pending}
                data-testid="account-delete-cancel"
                id="account-delete-cancel"
                onClick={cancelDelete}
                ref={cancelDeleteRef}
                type="button"
                variant="ghost"
              >
                {ACCOUNT_FORM.cancel}
              </Button>
              <Button
                aria-busy={deleteOutcome.pending || undefined}
                disabled={deleteOutcome.pending}
                data-testid="account-delete-confirm"
                id="account-delete-confirm"
                onClick={handleConfirmRemoveAccount}
                type="button"
                variant="destructive"
              >
                {confirmWords.confirm}
              </Button>
            </>
          ) : (
            <>
              <Button type="button" variant="ghost" onClick={handleDismiss}>
                {ACCOUNT_FORM.cancel}
              </Button>
              <Button
                disabled={saveBlocked}
                pending={isConfirmDisabled}
                type="button"
                onClick={onSave}
              >
                {isEditAccount ? ACCOUNT_FORM.save : ACCOUNT_FORM.addTitle}
              </Button>
            </>
          )
        }
        id="account-dialog"
        open={modalOpen}
        title={
          confirming
            ? confirmWords.title
            : isEditAccount
              ? ACCOUNT_FORM.editTitle
              : ACCOUNT_FORM.addTitle
        }
        onOpenChange={(open) => {
          if (open) {
            return;
          }
          // Escape or Close on the question goes back to the form; on the form it closes.
          if (confirming) {
            cancelDelete();
          } else {
            handleDismiss();
          }
        }}
      >
        {confirming ? (
          <>
            <p className={deleteConsequence()}>{confirmWords.body}</p>
            {deleteOutcome.error ? (
              <p role="alert" className={saveError()}>
                {deleteOutcome.error}
              </p>
            ) : null}
          </>
        ) : (
          <form
            className={sectionStack()}
            id={accountId}
            ref={formRef}
            onSubmit={(e) => e.preventDefault()}
          >
            {homeMode ? (
              <HomeFormFields
                choices={homeChoices}
                chosenId={
                  homeChoices?.side === "property"
                    ? (homePair.property?.id ?? "")
                    : (homePair.mortgage?.id ?? "")
                }
                errors={homeErrors}
                savedMortgage={homePair.mortgage !== null}
                showsOwnership={homeShowsOwnership}
                state={home}
                typeSelect={isEditAccount ? undefined : typeSelectField}
                onChange={(patch) => setHome((prev) => ({ ...prev, ...patch }))}
                onChoose={chooseHomePair}
                otherMortgagesNote={otherMortgagesNote(homePair)}
                offersRental={landlordOn}
                onDeleteMortgage={
                  isEditAccount && homePair.mortgage
                    ? () => {
                        dismissDelete();
                        setConfirmDeleteMortgage(true);
                        setConfirmDeleteOpen(true);
                      }
                    : undefined
                }
              />
            ) : (
              <>
                <fieldset
                  className={formSection()}
                  data-testid="account-form-section-about"
                  id="account-form-section-about"
                >
                  <legend className={formSectionLegend()}>{headingOf("about")}</legend>
                  <FormField error={shown(nameProblem)} label={ACCOUNT_FORM.name}>
                    {(field) => (
                      <TextInput
                        {...controlProps(field)}
                        name="name"
                        value={formInput.name}
                        onChange={(e) => update("name", e.target.value)}
                      />
                    )}
                  </FormField>
                  {typeSelectField}
                  {typeFlipsSign ? (
                    <p className={jointNotice()} data-testid="type-flips-sign-note" role="note">
                      {ACCOUNT_FORM.typeFlipsSign}
                    </p>
                  ) : null}
                  {fieldSet.kind ? (
                    <FormField label={fieldSet.kind.label}>
                      {(field) => (
                        <Select
                          {...controlProps(field)}
                          name="accountSubtype"
                          options={[
                            { value: "", label: ACCOUNT_FORM.notSet },
                            ...kindOptionsFor(
                              accountKindOptions(
                                fieldSet.kind?.options ?? [],
                                isEditAccount ? selectedAccount.accountSubtype : null,
                                { ukRules },
                              ),
                              landlordOn,
                              formInput.accountSubtype,
                            ).map((o) => ({
                              value: o.value,
                              label: o.label,
                            })),
                          ]}
                          value={formInput.accountSubtype}
                          onChange={(e) => update("accountSubtype", e.target.value)}
                        />
                      )}
                    </FormField>
                  ) : null}
                  {fieldSet.childMoney ? (
                    <ChildMoneyField
                      checked={formInput.childMoney}
                      fixedOn={fieldSet.childMoney.fixedOn}
                      onChange={(checked) => update("childMoney", checked)}
                    />
                  ) : null}
                  {fieldSet.studentLoanPlan ? (
                    <FormField error={planError ?? undefined} label={ACCOUNT_FORM.repaymentPlan}>
                      {(field) => (
                        <Select
                          {...controlProps(field)}
                          name="studentLoanPlan"
                          options={studentLoanPlans}
                          value={formInput.studentLoanPlan}
                          onChange={(e) => {
                            setPlanError(null);
                            update("studentLoanPlan", e.target.value);
                          }}
                        />
                      )}
                    </FormField>
                  ) : null}
                </fieldset>
                <fieldset
                  className={formSection()}
                  data-testid="account-form-section-amount"
                  id="account-form-section-amount"
                >
                  <legend className={formSectionLegend()}>{headingOf("amount")}</legend>
                  <FormField
                    hint={
                      [fieldSet.balanceHint, wholeBalanceHint].filter(Boolean).join(" ") ||
                      undefined
                    }
                    label={isLiability ? ACCOUNT_FORM.owed : ACCOUNT_FORM.balance}
                  >
                    {(field) => (
                      <CurrencyInput
                        {...controlProps(field)}
                        min={isLiability ? 0 : undefined}
                        name="balance"
                        value={formInput.balance === "" ? null : Number(formInput.balance)}
                        onValueChange={(v) => update("balance", asText(v))}
                      />
                    )}
                  </FormField>
                  {fieldSet.interestRate ? (
                    <FormField
                      hint={fieldSet.interestRate.hint}
                      label={fieldSet.interestRate.label}
                    >
                      {(field) => (
                        <PercentInput
                          {...controlProps(field)}
                          max={100}
                          min={0}
                          name="interestRate"
                          value={
                            formInput.interestRate === "" ? null : Number(formInput.interestRate)
                          }
                          onValueChange={(v) => update("interestRate", asText(v))}
                        />
                      )}
                    </FormField>
                  ) : null}
                  {fieldSet.potStatus ? (
                    <RadioCardGroup
                      legend={fieldSet.potStatus.legend}
                      name="pot-status"
                      options={fieldSet.potStatus.options}
                      value={pastPot ? "past" : "current"}
                      onValueChange={(next) =>
                        setFormInput((prev) => withPotStatus(prev, next === "current"))
                      }
                    />
                  ) : null}
                  {fieldSet.monthlyContribution ? (
                    <FormField
                      hint={pastPot ? PAST_POT_MONTHLY : undefined}
                      label={fieldSet.monthlyContribution.label}
                    >
                      {(field) => (
                        <CurrencyInput
                          {...controlProps(field)}
                          // A past pot takes no regular payment.
                          disabled={pastPot}
                          min={0}
                          name="monthlyContribution"
                          value={
                            formInput.monthlyContribution === ""
                              ? null
                              : Number(formInput.monthlyContribution)
                          }
                          onValueChange={(v) => update("monthlyContribution", asText(v))}
                        />
                      )}
                    </FormField>
                  ) : null}
                  {fieldSet.creditFields ? (
                    <>
                      <FormField
                        hint={ACCOUNT_FORM.creditLimitHint}
                        label={ACCOUNT_FORM.creditLimit}
                      >
                        {(field) => (
                          <CurrencyInput
                            {...controlProps(field)}
                            min={0}
                            name="creditLimit"
                            value={
                              formInput.creditLimit === "" ? null : Number(formInput.creditLimit)
                            }
                            onValueChange={(v) => update("creditLimit", asText(v))}
                          />
                        )}
                      </FormField>
                      <FormField hint={ACCOUNT_FORM.promoEndsHint} label={ACCOUNT_FORM.promoEnds}>
                        {(field) => (
                          <DatePicker
                            {...controlProps(field)}
                            clearable
                            name="promoZeroPercentUntil"
                            value={formInput.promoZeroPercentUntil}
                            onValueChange={(v) => update("promoZeroPercentUntil", v)}
                          />
                        )}
                      </FormField>
                    </>
                  ) : null}
                </fieldset>
                {headingOf("overdraft") && fieldSet.overdraft ? (
                  <fieldset
                    className={formSection()}
                    data-testid="account-form-section-overdraft"
                    id="account-form-section-overdraft"
                  >
                    <legend className={formSectionLegend()}>{headingOf("overdraft")}</legend>
                    <FormField
                      hint={fieldSet.overdraft.limit.hint}
                      label={fieldSet.overdraft.limit.label}
                    >
                      {(field) => (
                        <CurrencyInput
                          {...controlProps(field)}
                          min={0}
                          name="creditLimit"
                          value={
                            formInput.creditLimit === "" ? null : Number(formInput.creditLimit)
                          }
                          onValueChange={(v) => update("creditLimit", asText(v))}
                        />
                      )}
                    </FormField>
                    <FormField label={fieldSet.overdraft.rate.label}>
                      {(field) => (
                        <PercentInput
                          {...controlProps(field)}
                          max={100}
                          min={0}
                          name="interestRate"
                          value={
                            formInput.interestRate === "" ? null : Number(formInput.interestRate)
                          }
                          onValueChange={(v) => update("interestRate", asText(v))}
                        />
                      )}
                    </FormField>
                  </fieldset>
                ) : null}
                {headingOf("ownership") ? (
                  <fieldset
                    className={formSection()}
                    data-testid="account-form-section-ownership"
                    id="account-form-section-ownership"
                  >
                    <legend className={formSectionLegend()}>{headingOf("ownership")}</legend>
                    {showsJoint ? (
                      <>
                        <JointOwnershipFields
                          ownership={formInput.ownership}
                          sharePercent={formInput.sharePercent}
                          onOwnershipChange={(next) =>
                            setFormInput((prev) => ({
                              ...prev,
                              ownership: next,
                              sharePercent: prev.sharePercent ?? DEFAULT_JOINT_SHARE_PERCENT,
                            }))
                          }
                          onSharePercentChange={(v) => update("sharePercent", v)}
                        />
                        {jointLiabilityNotice ? (
                          <p className={jointNotice()} role="note">
                            {jointLiabilityNotice}
                          </p>
                        ) : null}
                      </>
                    ) : becomesSole ? (
                      <p className={jointNotice()} role="note">
                        {ACCOUNT_FORM.becomesSole(ukRules)}
                      </p>
                    ) : null}
                  </fieldset>
                ) : null}
                {headingOf("mortgageTerm") ? (
                  <fieldset
                    className={formSection()}
                    data-testid="account-form-section-mortgageTerm"
                    id="account-form-section-mortgageTerm"
                  >
                    <legend className={formSectionLegend()}>{headingOf("mortgageTerm")}</legend>
                    <FormField label={ACCOUNT_FORM.repaid}>
                      {(field) => (
                        <Select
                          {...controlProps(field)}
                          name="repaymentType"
                          options={[
                            { value: "", label: ACCOUNT_FORM.notSet },
                            ...MORTGAGE_REPAYMENT_OPTIONS,
                          ]}
                          value={formInput.repaymentType}
                          onChange={(e) => update("repaymentType", e.target.value)}
                        />
                      )}
                    </FormField>
                    <div className={fieldPair()}>
                      <FormField label={ACCOUNT_FORM.yearsLeft}>
                        {(field) => (
                          <WholeNumberInput
                            {...controlProps(field)}
                            max={50}
                            min={0}
                            name="termYears"
                            value={formInput.termYears === "" ? null : Number(formInput.termYears)}
                            onValueChange={(v) => update("termYears", asText(v))}
                          />
                        )}
                      </FormField>
                      <FormField label={ACCOUNT_FORM.months}>
                        {(field) => (
                          <WholeNumberInput
                            {...controlProps(field)}
                            max={11}
                            min={0}
                            name="termExtraMonths"
                            value={
                              formInput.termExtraMonths === ""
                                ? null
                                : Number(formInput.termExtraMonths)
                            }
                            onValueChange={(v) => update("termExtraMonths", asText(v))}
                          />
                        )}
                      </FormField>
                    </div>
                    <FormField label={ACCOUNT_FORM.fixedRateEnds}>
                      {(field) => (
                        <DatePicker
                          {...controlProps(field)}
                          clearable
                          name="fixedRateEndDate"
                          value={formInput.fixedRateEndDate}
                          onValueChange={(v) => update("fixedRateEndDate", v)}
                        />
                      )}
                    </FormField>
                  </fieldset>
                ) : null}
                {headingOf("property") ? (
                  <fieldset
                    className={formSection()}
                    data-testid="account-form-section-property"
                    id="account-form-section-property"
                  >
                    <legend className={formSectionLegend()}>{headingOf("property")}</legend>
                    {showLinkSelect ? (
                      <FormField label={ACCOUNT_FORM.whichProperty}>
                        {(field) => (
                          <Select
                            {...controlProps(field)}
                            name="linkedAccountId"
                            options={[
                              { value: "", label: ACCOUNT_FORM.notLinked },
                              ...linkableProperties.map((p) => ({
                                value: p.id,
                                label: p.name || ACCOUNT_FORM.propertyFallback,
                              })),
                            ]}
                            value={linkedAccountId}
                            onChange={(e) => {
                              setLinkTouched(true);
                              update("linkedAccountId", e.target.value);
                            }}
                          />
                        )}
                      </FormField>
                    ) : null}
                    {showHomeValue ? (
                      <>
                        <FormField
                          label={
                            propertyIsRental ? ACCOUNT_FORM.propertyValue : ACCOUNT_FORM.homeValue
                          }
                          labelAddon={
                            <InfoTip
                              descriptionId={HOME_VALUE_NOTE_ID}
                              label={
                                propertyIsRental
                                  ? "About the property value"
                                  : "About your home value"
                              }
                              term={propertyIsRental ? "Property value" : "Home value"}
                            >
                              {propertyIsRental
                                ? ACCOUNT_FORM.propertyValueHint
                                : ACCOUNT_FORM.homeValueHint}
                            </InfoTip>
                          }
                        >
                          {(field) => (
                            <CurrencyInput
                              {...controlProps({
                                ...field,
                                describedBy: [field.describedBy, HOME_VALUE_NOTE_ID]
                                  .filter(Boolean)
                                  .join(" "),
                              })}
                              min={0}
                              name="homeValue"
                              value={homeValue}
                              onValueChange={setHomeValue}
                            />
                          )}
                        </FormField>
                        {/* The property is added at the mortgage's share, so both sides use it. */}
                        {propertyIsRental ? null : (
                          <HomeEquityLine
                            homeSharePercent={resolvedShare}
                            homeValue={homeValue}
                            mortgageBalance={equityOwed}
                            mortgageSharePercent={resolvedShare}
                          />
                        )}
                      </>
                    ) : null}
                  </fieldset>
                ) : null}
              </>
            )}
            {saveErrorText ? (
              <p role="alert" className={saveError()}>
                {saveErrorText}
              </p>
            ) : null}
          </form>
        )}
      </Dialog>
    </>
  );
};

export default AddEditAccountsDialogBtn;

import {
  DELETE,
  reauthConfirmed,
  RESET,
  WEB_DELETE,
  WEB_FINISH_DELETION,
  WEB_RESET,
} from "@flump/copy/accountData";
/**
 * The export and the deletion as a screen drives them (E12 S9, plan 9.10). The requests themselves
 * live in `src/data` (`exportData.ts`, `deleteAccount.ts`) and reach screens through the app
 * session (`AppSession.accountData`); what each outcome does to the session (the wipe, the last
 * step) is the session controller's. Shared by the Data page, the delete page, the last step, and
 * the Terms screen.
 */
import {
  BUSINESS_HAS_PEOPLE,
  BUSINESS_HAS_PEOPLE_LINK,
  DELETE_HAS_PEOPLE,
  DELETE_HAS_PEOPLE_TERMS,
} from "@flump/copy/businessPeople";
import type { BusinessPeriod } from "@flump/finance-engine/business-money";
import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { useSession } from "../../auth/SessionProvider";
import type { ExportState } from "../../components/ExportDataSection/ExportDataSection";
import type { DeleteOutcome } from "../../data/deleteAccount";
import type { ConfirmEmailChangeOutcome, StartEmailChangeOutcome } from "../../data/emailChange";
import type { ExportFormat, ExportOutcome } from "../../data/exportData";
import { queryKeys } from "../../data/queryKeys";
import type { ResetFinancialDataOutcome } from "../../data/resetFinancialData";
import { signInAgainProblem, useSignInAgain } from "./useSignInAgain";

/** What the app session hands these hooks: the requests, with the session's token. */
export interface AccountDataActions {
  exportData(format?: ExportFormat): Promise<ExportOutcome>;
  yearPack(period: BusinessPeriod): Promise<ExportOutcome>;
  deleteAccount(): Promise<DeleteOutcome>;
  resetFinancialData(): Promise<ResetFinancialDataOutcome>;
  startEmailChange(newEmail: string): Promise<StartEmailChangeOutcome>;
  confirmEmailChange(code: string): Promise<ConfirmEmailChangeOutcome>;
}

/** "Download your data": the section's state, the file last asked for, and the download. */
type ExportData = {
  state: ExportState;
  format: ExportFormat;
  download: (format: ExportFormat) => void;
  available: boolean;
};

export function useExportData(): ExportData {
  const { state, share, available } = useFileShare();
  const [format, setFormat] = useState<ExportFormat>("json");
  const download = (wanted: ExportFormat) =>
    share((actions) => {
      setFormat(wanted);
      return actions.exportData(wanted);
    });
  return { state, format, download, available };
}

/** A business's year pack: the state of the last one asked for, and the download. */
export function useYearPack(): {
  state: ExportState;
  asked: BusinessPeriod | null;
  download: (period: BusinessPeriod) => void;
  available: boolean;
} {
  const { state, share, available } = useFileShare();
  const [asked, setAsked] = useState<BusinessPeriod | null>(null);
  const download = (period: BusinessPeriod) =>
    share((actions) => {
      setAsked(period);
      return actions.yearPack(period);
    });
  return { state, asked, download, available };
}

function useFileShare() {
  const app = useSession();
  const [state, setState] = useState<ExportState>("idle");
  const inFlight = useRef(false);
  const actions = app?.accountData;

  async function run(request: (actions: AccountDataActions) => Promise<ExportOutcome>) {
    if (inFlight.current || !app || !actions) {
      return;
    }
    inFlight.current = true;
    setState("pending");
    try {
      const outcome = await request(actions);
      if (outcome === "accountDeleted") {
        // An erased account: the last step of the deletion replaces this screen.
        app.session.deletionPending();
        setState("idle");
      } else if (outcome === "ended") {
        // The session has ended and its own screen shows.
        setState("idle");
      } else {
        setState(outcome);
      }
    } catch {
      setState("failed");
    } finally {
      inFlight.current = false;
    }
  }

  const share = (request: Parameters<typeof run>[0]) => void run(request);
  return { state, share, available: Boolean(actions) };
}

/** Which words the deletion speaks: the first request, or the last step's repeat. */
export type DeletionStep = "delete" | "finish";

export interface DeletionFlow {
  pending: boolean;
  confirmLabel: string;
  pendingLabel: string;
  message: { text: string; tone: "danger" | "info" } | null;
  /** "Sign in again", after a 403 `recent_login_required`, or the way to the people in the business. */
  action: { label: string; onPress(): void; pending: boolean } | null;
  confirm: () => void;
}

const WORDS: Record<
  DeletionStep,
  { confirm: string; pending: string; rateLimited: string; failed: string }
> = {
  delete: {
    confirm: WEB_DELETE.confirm,
    pending: WEB_DELETE.pending,
    rateLimited: WEB_DELETE.rateLimited,
    failed: WEB_DELETE.failed,
  },
  finish: {
    confirm: WEB_FINISH_DELETION.confirm,
    pending: WEB_FINISH_DELETION.pending,
    rateLimited: WEB_FINISH_DELETION.rateLimited,
    failed: WEB_FINISH_DELETION.failed,
  },
};

/**
 * The deletion request and what each answer leads to. `deleted` wipes the device (the session
 * does it, with no server sign-out); `identity_pending` and a 410 move to the last step; a 403
 * offers "Sign in again", which re-authenticates in place and deletes nothing: the person presses
 * the button again. When others use the person's business nothing is deleted; `onOpenBusiness` opens
 * the page where it can be handed over, and is left out where the terms keep it shut.
 */
export function useDeletionFlow(step: DeletionStep, onOpenBusiness?: () => void): DeletionFlow {
  const app = useSession();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<DeletionFlow["message"]>(null);
  const [needsSignIn, setNeedsSignIn] = useState(false);
  const [toBusiness, setToBusiness] = useState(false);
  const reauth = useSignInAgain();
  const [stillPending, setStillPending] = useState(false);
  const inFlight = useRef(false);
  const words = WORDS[step];
  const confirmLabel =
    step === "finish" && stillPending ? WEB_FINISH_DELETION.retry : words.confirm;

  async function run() {
    const actions = app?.accountData;
    if (inFlight.current || !app || !actions) {
      return;
    }
    inFlight.current = true;
    setPending(true);
    setMessage(null);
    setNeedsSignIn(false);
    setToBusiness(false);
    let outcome: DeleteOutcome;
    try {
      outcome = await actions.deleteAccount();
    } catch {
      outcome = "failed";
    }
    inFlight.current = false;
    setPending(false);
    switch (outcome) {
      case "deleted":
        await app.session.accountDeleted();
        return;
      case "identityPending":
      case "accountDeleted":
        if (step === "delete") {
          app.session.deletionPending();
          return;
        }
        setStillPending(true);
        return setMessage({ text: WEB_FINISH_DELETION.identityPending, tone: "danger" });
      case "recentLoginRequired":
        setNeedsSignIn(true);
        return setMessage({ text: WEB_DELETE.recentLogin, tone: "danger" });
      case "businessHasPeople":
        setToBusiness(true);
        return setMessage({
          text: onOpenBusiness ? DELETE_HAS_PEOPLE : DELETE_HAS_PEOPLE_TERMS,
          tone: "danger",
        });
      case "unavailable":
        return setMessage({ text: DELETE.unavailable, tone: "danger" });
      case "rateLimited":
        return setMessage({ text: words.rateLimited, tone: "danger" });
      case "noAnswer":
        return setMessage({ text: DELETE.noAnswer, tone: "danger" });
      case "failed":
        return setMessage({ text: words.failed, tone: "danger" });
    }
  }

  async function signInAgain() {
    const result = await reauth.signInAgain();
    if (result === "confirmed") {
      setNeedsSignIn(false);
      setMessage({ text: reauthConfirmed(confirmLabel), tone: "info" });
      return;
    }
    const problem = result && signInAgainProblem(result);
    if (problem) {
      setMessage({ text: problem, tone: "danger" });
    }
  }

  const openBusiness = () => {
    setToBusiness(false);
    setMessage(null);
    onOpenBusiness?.();
  };

  return {
    pending,
    confirmLabel,
    pendingLabel: words.pending,
    message,
    action: needsSignIn
      ? {
          label: WEB_DELETE.signInAgain,
          onPress: () => void signInAgain(),
          pending: reauth.pending,
        }
      : toBusiness
        ? businessAction(onOpenBusiness && openBusiness)
        : null,
    confirm: () => void run(),
  };
}

const businessAction = (onOpen: (() => void) | undefined): DeletionFlow["action"] =>
  onOpen ? { label: BUSINESS_HAS_PEOPLE_LINK, onPress: onOpen, pending: false } : null;

/** The queries holding financial rows: everything the reset deletes. */
const FINANCIAL_KEYS = [
  queryKeys.accounts(),
  queryKeys.accountDetails(),
  queryKeys.checkIns(),
  queryKeys.budgetEntries(),
  queryKeys.taxRecords(),
  queryKeys.retirementPlan(),
  queryKeys.savedPlans(),
  queryKeys.workLogs(),
  queryKeys.business(),
];

/**
 * "Delete your financial data" (E12 S15, plan 9.10i), as web's `DataTab`: one request at a time
 * (the ref, not the pending state a render behind, stops a double tap sending two). On `reset` the
 * saved figures on this phone go (the offline copy and every financial read; web clears its stored
 * copy too), the reset profile is written into the one profile query, the success line shows (its
 * InlineAlert reads it out), and `onReset` returns the person to setup. A 403 offers "Sign in again", which deletes
 * nothing: the person presses the button again.
 */
export function useResetFinancialDataFlow(
  onReset: () => void,
  onOpenBusiness?: () => void,
): DeletionFlow & { done: boolean } {
  const app = useSession();
  const queryClient = useQueryClient();
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);
  const [message, setMessage] = useState<DeletionFlow["message"]>(null);
  const [needsSignIn, setNeedsSignIn] = useState(false);
  const [toBusiness, setToBusiness] = useState(false);
  const reauth = useSignInAgain();
  const inFlight = useRef(false);

  async function run() {
    const actions = app?.accountData;
    if (inFlight.current || !app || !actions) {
      return;
    }
    inFlight.current = true;
    setPending(true);
    setMessage(null);
    setNeedsSignIn(false);
    setToBusiness(false);
    let outcome: ResetFinancialDataOutcome;
    try {
      outcome = await actions.resetFinancialData();
    } catch {
      outcome = { status: "failed" };
    }
    if (outcome.status === "reset") {
      // Order matters (security review): reads already in flight are cancelled first, so an answer
      // from before the reset can never land in the cache; then every financial query is reset, so
      // a screen still open shows nothing old and reads again; only then is the offline copy wiped,
      // so nothing old is saved back into it after the wipe.
      await Promise.all(
        [...FINANCIAL_KEYS, queryKeys.userProfile()].map((queryKey) =>
          queryClient.cancelQueries({ queryKey }).catch(() => undefined),
        ),
      );
      queryClient.setQueryData(queryKeys.userProfile(), outcome.profile);
      for (const queryKey of FINANCIAL_KEYS) {
        // Not awaited: the reads again go on behind the return to setup.
        queryClient.resetQueries({ queryKey }).catch(() => undefined);
      }
      await app.offlineCache?.wipe().catch(() => undefined);
      await app.checkInReminder?.clear().catch(() => undefined);
      await app.dateReminders?.clear().catch(() => undefined);
      await app.widgetFigures?.clear().catch(() => undefined);
      setDone(true);
      setMessage({ text: WEB_RESET.success, tone: "info" });
      // The request is not sent again from this page: it has gone back to setup.
      onReset();
      return;
    }
    inFlight.current = false;
    setPending(false);
    switch (outcome.status) {
      case "recentLoginRequired":
        setNeedsSignIn(true);
        return setMessage({ text: WEB_RESET.recentLogin, tone: "danger" });
      case "businessHasPeople":
        setToBusiness(true);
        return setMessage({ text: BUSINESS_HAS_PEOPLE, tone: "danger" });
      case "noAnswer":
        // It may have landed: read everything again (nothing is wiped on a guess).
        for (const queryKey of [...FINANCIAL_KEYS, queryKeys.userProfile()]) {
          queryClient.invalidateQueries({ queryKey }).catch(() => undefined);
        }
        return setMessage({ text: RESET.noAnswer, tone: "danger" });
      case "failed":
        return setMessage({ text: WEB_RESET.failed, tone: "danger" });
    }
  }

  async function signInAgain() {
    const result = await reauth.signInAgain();
    if (result === "confirmed") {
      setNeedsSignIn(false);
      setMessage({ text: reauthConfirmed(WEB_RESET.confirm), tone: "info" });
      return;
    }
    const problem = result && signInAgainProblem(result);
    if (problem) {
      setMessage({ text: problem, tone: "danger" });
    }
  }

  return {
    pending,
    done,
    confirmLabel: WEB_RESET.confirm,
    pendingLabel: WEB_RESET.pending,
    message,
    action: needsSignIn
      ? { label: WEB_RESET.signInAgain, onPress: () => void signInAgain(), pending: reauth.pending }
      : toBusiness
        ? businessAction(onOpenBusiness)
        : null,
    confirm: () => void run(),
  };
}

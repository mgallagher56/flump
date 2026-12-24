import {
  ChangeInvoicePaidDateRequest,
  CreateInvoiceRequest,
  CreateWorkLogEntryRequest,
  DeleteInvoiceResponse,
  DeleteWorkLogEntryResponse,
  InvoiceListResponse,
  InvoiceResponse,
  InvoicingSettingsResponse,
  DiscardWorkTimerResponse,
  MarkInvoicePaidRequest,
  StartWorkTimerRequest,
  StopWorkTimerResponse,
  UpdateInvoiceRequest,
  UpdateInvoicingSettingsRequest,
  UpdateWorkLogEntryRequest,
  WorkLogEntryListResponse,
  WorkLogEntryResponse,
  usesUkRules,
  WorkTimerResponse,
} from "@flump/api-contract";
import type { StopWorkTimerRequest } from "@flump/api-contract";
import {
  shownInvoiceRefusal,
  WORK_TIMER_COPY,
  workTimerSavedLine,
} from "@flump/finance-engine/invoicing";
import { selectInvoicesInSelfAssessment } from "@flump/finance-engine/self-assessment";
import { useEffect } from "react";
import type { ReactElement } from "react";
import {
  data,
  useFetcher,
  useLoaderData,
  useLocation,
  useNavigate,
  useRevalidator,
} from "react-router";
import type {
  ActionFunctionArgs,
  LoaderFunctionArgs,
  MetaFunction,
  ShouldRevalidateFunction,
} from "react-router";
import { SectionIntro } from "~/features/intro/components/SectionIntro/SectionIntro";
import { InvoicingWorkspace } from "~/features/invoicing/components/InvoicingWorkspace/InvoicingWorkspace";
import { plusPromptResponse } from "~/features/plus/plus.server";
import { isPlusRefusal, plusPromptOf } from "~/features/plus/plusPrompt";
import { londonDate } from "~/features/snapshot/snapshotModel";
import { MtdNotice } from "~/features/tax/components/MtdNotice/MtdNotice";
import { mtdNoticeCopy } from "~/features/tax/mtdNotice";
import { loadMtdNotice } from "~/features/tax/mtdNotice.server";
import { useRolloutFeatures } from "~/hooks/useRolloutFeatures";
import { useUserProfile } from "~/hooks/useUserProfile";
import { backendFetch, backendFetchAll } from "~/services/backend-client.server";
import { BackendError } from "~/services/backend-error";
import { ifMatchFromForm, revalidateOnConflict } from "~/services/conflict";
import { actionErrorResponse, throwRouteError } from "~/services/route-error.server";
import { getAuthSession, requireAccessToken } from "~/utils/auth.server";
import { isFeatureOn } from "~/utils/rollout";

export const meta: MetaFunction = () => [{ title: "Work log and invoicing | Flump" }];

/** Plain en-GB message shown when the server refuses an invoicing write (409 or 400). */
export const INVOICING_REFUSAL_MESSAGE =
  "That change could not be saved. The page has been refreshed with the latest details.";

export const shouldRevalidate: ShouldRevalidateFunction = (args) =>
  revalidateOnConflict(args) || args.actionStatus === 409 || args.actionStatus === 400;

/** Reads the settled error message from a fetcher, or null while pending or after success. */
export function actionErrorFromFetcher(
  state: "idle" | "loading" | "submitting",
  fetcherData: unknown,
): string | null {
  if (state !== "idle" || typeof fetcherData !== "object" || fetcherData === null) {
    return null;
  }
  const candidate = fetcherData as { success?: unknown; error?: unknown };
  if (candidate.success === false && typeof candidate.error === "string") {
    return candidate.error;
  }
  return null;
}

/** The "Saved 1.25 hours to ..." line from a settled stop, or null. */
export function timerSavedFromFetcher(
  state: "idle" | "loading" | "submitting",
  fetcherData: unknown,
): string | null {
  if (state !== "idle" || typeof fetcherData !== "object" || fetcherData === null) {
    return null;
  }
  const candidate = fetcherData as { timerSaved?: unknown };
  return typeof candidate.timerSaved === "string" ? candidate.timerSaved : null;
}

export const loader = async (args: LoaderFunctionArgs) => {
  const { accessToken } = await getAuthSession(args, { ensureSignedIn: true });
  const token = requireAccessToken({ accessToken });

  const today = londonDate();
  const [settingsRes, workLogs, invoices, timerRes, tax] = await Promise.all([
    backendFetch("/invoicing/settings", {
      schema: InvoicingSettingsResponse,
      accessToken: token,
      signal: args.request.signal,
      method: "GET",
    }).catch(throwRouteError),
    backendFetchAll("/work-logs", {
      schema: WorkLogEntryListResponse,
      accessToken: token,
      signal: args.request.signal,
      items: (page) => page.entries,
    }).catch(throwRouteError),
    backendFetchAll("/invoices", {
      schema: InvoiceListResponse,
      accessToken: token,
      signal: args.request.signal,
      items: (page) => page.invoices,
    }).catch(throwRouteError),
    backendFetch("/work-timer", {
      schema: WorkTimerResponse,
      accessToken: token,
      signal: args.request.signal,
      method: "GET",
    }).catch(throwRouteError),
    // The Making Tax Digital line (E28) and its records. Never fails the page: null on any error.
    loadMtdNotice(token, args.request.signal, today),
  ]);

  const settings = settingsRes.settings;
  const settingsEtag = settings.updatedAt ? `"${settings.updatedAt}"` : null;

  return {
    settings,
    settingsEtag,
    workLogs,
    invoices,
    timer: timerRes.timer,
    // New work, issue and paid dates default to today on the Europe/London clock.
    today,
    mtdPosition: tax.position,
    invoicesInSelfAssessment: tax.records
      ? selectInvoicesInSelfAssessment(tax.records, invoices, today)
      : null,
  };
};

/**
 * The line for a timer write the server refused because the timer changed elsewhere: a stop or
 * discard of a timer already gone (404), or a start while one is running (409). Undefined for
 * anything else, which takes the page's usual lines.
 */
export function workTimerRefusal(intent: string, error: unknown): string | undefined {
  if (!(error instanceof BackendError)) {
    return undefined;
  }
  if ((intent === "stop-work-timer" || intent === "discard-work-timer") && error.status === 404) {
    return WORK_TIMER_COPY.alreadyStopped;
  }
  if (intent === "start-work-timer" && error.status === 409) {
    return WORK_TIMER_COPY.alreadyRunning;
  }
  return undefined;
}

/** A request schema: its `parse` checks the payload and returns the typed request. */
interface PayloadSchema<T> {
  parse: (input: unknown) => T;
}

/** A payload the request schema refused (or that is not JSON): answered with the refusal line. */
class PayloadRefusedError extends Error {
  constructor(cause: unknown) {
    super("Invoicing payload refused", { cause });
    this.name = "PayloadRefusedError";
  }
}

/** The form's JSON `payload` (an empty object when blank), parsed by the route's request schema. */
function parsePayload<T>(formData: FormData, schema: PayloadSchema<T>): T {
  const raw = formData.get("payload");
  try {
    return schema.parse(typeof raw === "string" && raw.trim() !== "" ? JSON.parse(raw) : {});
  } catch (error) {
    throw new PayloadRefusedError(error);
  }
}

export const action = async (args: ActionFunctionArgs) => {
  const { accessToken } = await getAuthSession(args, { ensureSignedIn: true });
  const token = requireAccessToken({ accessToken });
  const formData = await args.request.formData();
  const intent = String(formData.get("intent") ?? "");
  const id = String(formData.get("id") ?? "");

  try {
    switch (intent) {
      case "update-settings": {
        const parsed = parsePayload(formData, UpdateInvoicingSettingsRequest);
        const result = await backendFetch("/invoicing/settings", {
          schema: InvoicingSettingsResponse,
          accessToken: token,
          method: "PATCH",
          body: parsed,
          ifMatch: ifMatchFromForm(formData),
        });
        return { ok: true as const, settings: result.settings };
      }
      case "create-work-log": {
        const parsed = parsePayload(formData, CreateWorkLogEntryRequest);
        const result = await backendFetch("/work-logs", {
          schema: WorkLogEntryResponse,
          accessToken: token,
          method: "POST",
          body: parsed,
        });
        return { ok: true as const, entry: result.entry };
      }
      case "update-work-log": {
        const parsed = parsePayload(formData, UpdateWorkLogEntryRequest);
        const result = await backendFetch(`/work-logs/${encodeURIComponent(id)}`, {
          schema: WorkLogEntryResponse,
          accessToken: token,
          method: "PATCH",
          body: parsed,
          ifMatch: ifMatchFromForm(formData),
        });
        return { ok: true as const, entry: result.entry };
      }
      case "delete-work-log": {
        const result = await backendFetch(`/work-logs/${encodeURIComponent(id)}`, {
          schema: DeleteWorkLogEntryResponse,
          accessToken: token,
          method: "DELETE",
        });
        return { ok: true as const, deletedId: result.id };
      }
      case "create-invoice": {
        const parsed = parsePayload(formData, CreateInvoiceRequest);
        const result = await backendFetch("/invoices", {
          schema: InvoiceResponse,
          accessToken: token,
          method: "POST",
          body: parsed,
        });
        return { ok: true as const, invoice: result.invoice };
      }
      case "update-invoice": {
        const parsed = parsePayload(formData, UpdateInvoiceRequest);
        const result = await backendFetch(`/invoices/${encodeURIComponent(id)}`, {
          schema: InvoiceResponse,
          accessToken: token,
          method: "PATCH",
          body: parsed,
          ifMatch: ifMatchFromForm(formData),
        });
        return { ok: true as const, invoice: result.invoice };
      }
      case "delete-invoice": {
        const result = await backendFetch(`/invoices/${encodeURIComponent(id)}`, {
          schema: DeleteInvoiceResponse,
          accessToken: token,
          method: "DELETE",
        });
        return { ok: true as const, deletedId: result.id };
      }
      case "issue-invoice": {
        const result = await backendFetch(`/invoices/${encodeURIComponent(id)}/issue`, {
          schema: InvoiceResponse,
          accessToken: token,
          method: "POST",
          body: {},
          ifMatch: ifMatchFromForm(formData),
        });
        return { ok: true as const, invoice: result.invoice };
      }
      case "mark-invoice-paid": {
        const parsed = parsePayload(formData, MarkInvoicePaidRequest);
        const result = await backendFetch(`/invoices/${encodeURIComponent(id)}/mark-paid`, {
          schema: InvoiceResponse,
          accessToken: token,
          method: "POST",
          body: parsed,
          ifMatch: ifMatchFromForm(formData),
        });
        return { ok: true as const, invoice: result.invoice };
      }
      case "change-invoice-paid-date": {
        const parsed = parsePayload(formData, ChangeInvoicePaidDateRequest);
        const result = await backendFetch(`/invoices/${encodeURIComponent(id)}/change-paid-date`, {
          schema: InvoiceResponse,
          accessToken: token,
          method: "POST",
          body: parsed,
          ifMatch: ifMatchFromForm(formData),
        });
        return { ok: true as const, invoice: result.invoice };
      }
      case "mark-invoice-unpaid": {
        const result = await backendFetch(`/invoices/${encodeURIComponent(id)}/mark-unpaid`, {
          schema: InvoiceResponse,
          accessToken: token,
          method: "POST",
          body: {},
          ifMatch: ifMatchFromForm(formData),
        });
        return { ok: true as const, invoice: result.invoice };
      }
      case "void-invoice": {
        const result = await backendFetch(`/invoices/${encodeURIComponent(id)}/void`, {
          schema: InvoiceResponse,
          accessToken: token,
          method: "POST",
          body: {},
          ifMatch: ifMatchFromForm(formData),
        });
        return { ok: true as const, invoice: result.invoice };
      }
      case "restore-invoice": {
        const result = await backendFetch(`/invoices/${encodeURIComponent(id)}/restore-draft`, {
          schema: InvoiceResponse,
          accessToken: token,
          method: "POST",
          body: {},
          ifMatch: ifMatchFromForm(formData),
        });
        return { ok: true as const, invoice: result.invoice };
      }
      case "sync-invoice-to-tax": {
        const result = await backendFetch(`/invoices/${encodeURIComponent(id)}/sync-to-tax`, {
          schema: InvoiceResponse,
          accessToken: token,
          method: "POST",
          body: {},
          ifMatch: ifMatchFromForm(formData),
        });
        return { ok: true as const, invoice: result.invoice };
      }
      case "start-work-timer": {
        const parsed = parsePayload(formData, StartWorkTimerRequest);
        const result = await backendFetch("/work-timer", {
          schema: WorkTimerResponse,
          accessToken: token,
          method: "POST",
          body: parsed,
        });
        return { ok: true as const, timer: result.timer };
      }
      case "stop-work-timer": {
        const result = await backendFetch("/work-timer/stop", {
          schema: StopWorkTimerResponse,
          accessToken: token,
          method: "POST",
          body: { id } satisfies StopWorkTimerRequest,
        });
        return {
          ok: true as const,
          timerSaved: workTimerSavedLine(result.hoursAdded, result.entry.description),
        };
      }
      case "discard-work-timer": {
        const result = await backendFetch(`/work-timer/${encodeURIComponent(id)}`, {
          schema: DiscardWorkTimerResponse,
          accessToken: token,
          method: "DELETE",
        });
        return { ok: true as const, discardedTimerId: result.id };
      }
      default: {
        throw new Error(`Unsupported invoicing action intent: ${intent}`);
      }
    }
  } catch (error) {
    // The page checks every field before sending, so this is a backstop: nothing is sent.
    if (error instanceof PayloadRefusedError) {
      return data({ success: false as const, error: INVOICING_REFUSAL_MESSAGE }, { status: 400 });
    }
    // The free plan's invoices a month are used up (Flump Plus): a note, not an error. The
    // invoice stays as it was, a draft that can still be edited.
    if (isPlusRefusal(error)) {
      return plusPromptResponse("invoices");
    }
    // The timer changed elsewhere (stopped on the phone, or one started there): say so and
    // reload the page, which a 409 does.
    const timerRefusal = workTimerRefusal(intent, error);
    if (timerRefusal) {
      return data({ success: false as const, error: timerRefusal }, { status: 409 });
    }
    if (error instanceof BackendError && (error.status === 409 || error.status === 400)) {
      return data(
        {
          success: false as const,
          error: shownInvoiceRefusal(error.detail) ?? INVOICING_REFUSAL_MESSAGE,
        },
        { status: error.status },
      );
    }
    return actionErrorResponse(error);
  }
};

const INVOICING_INTRO = ["invoicing"] as const;

export default function InvoicingRoute(): ReactElement {
  const loaderData = useLoaderData<typeof loader>();
  const fetcher = useFetcher<typeof action>();
  const actionError = actionErrorFromFetcher(fetcher.state, fetcher.data);
  const plusPrompt = fetcher.state === "idle" ? plusPromptOf(fetcher.data) : null;
  // Home's "Log work" lands here with #log-work: open at the add form, ready to type. The hash is
  // then dropped from the address, so a later remount (a new settings etag) or Back and Forward
  // never moves focus again.
  const location = useLocation();
  const navigate = useNavigate();
  const startLogging = location.hash === "#log-work";
  const { profile, updateProfile } = useUserProfile();
  const ukRules = usesUkRules(profile.country);
  const selfAssessmentOn = isFeatureOn(useRolloutFeatures(), "selfAssessment") && ukRules;
  useEffect(() => {
    if (startLogging) {
      void navigate(
        { pathname: location.pathname, search: location.search, hash: "" },
        { replace: true, preventScrollReset: true },
      );
    }
  }, [startLogging, navigate, location.pathname, location.search]);
  // The timer can be started or stopped on the phone: coming back to this tab reads it again,
  // so the card never shows a timer that is no longer running.
  const revalidator = useRevalidator();
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible" && revalidator.state === "idle") {
        void revalidator.revalidate();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [revalidator]);

  const submitAction = (
    intent: string,
    options: { id?: string; payload?: unknown; ifMatch?: string | null } = {},
  ) => {
    const fd = new FormData();
    fd.set("intent", intent);
    if (options.id) {
      fd.set("id", options.id);
    }
    if (options.payload !== undefined) {
      fd.set("payload", JSON.stringify(options.payload));
    }
    if (options.ifMatch) {
      fd.set("version", options.ifMatch.replaceAll(/^"|"$/g, ""));
    }
    void fetcher.submit(fd, { method: "post" });
  };

  return (
    <>
      {/* The section's first-visit intro; "Log work" opens the add form, as Home's does. */}
      <SectionIntro
        enabledPages={profile.enabledPages}
        introsSeen={profile.introsSeen}
        onAction={() => void navigate({ hash: "log-work" })}
        onSeen={(introsSeen) => updateProfile({ introsSeen })}
        sections={INVOICING_INTRO}
      />
      <InvoicingWorkspace
        key={loaderData.settingsEtag ?? "unsaved"}
        settings={loaderData.settings}
        settingsEtag={loaderData.settingsEtag}
        workLogs={loaderData.workLogs}
        invoices={loaderData.invoices}
        todayIso={loaderData.today}
        startLogging={startLogging}
        actionError={actionError}
        plusPrompt={plusPrompt}
        notice={ukRules ? <MtdNotice copy={mtdNoticeCopy(loaderData.mtdPosition)} /> : null}
        ukRules={ukRules}
        selfAssessmentOn={selfAssessmentOn}
        invoicesInSelfAssessment={loaderData.invoicesInSelfAssessment}
        workTimer={{
          timer: loaderData.timer,
          savedLine: timerSavedFromFetcher(fetcher.state, fetcher.data),
          onStart: (payload) => submitAction("start-work-timer", { payload }),
          onStop: (timerId) => submitAction("stop-work-timer", { id: timerId }),
          onDiscard: (timerId) => submitAction("discard-work-timer", { id: timerId }),
        }}
        isSubmitting={fetcher.state !== "idle"}
        onCreateWorkLog={(payload) => submitAction("create-work-log", { payload })}
        onUpdateWorkLog={(id, payload, ifMatch) =>
          submitAction("update-work-log", { id, payload, ifMatch })
        }
        onDeleteWorkLog={(id) => submitAction("delete-work-log", { id })}
        onCreateInvoice={(payload) => submitAction("create-invoice", { payload })}
        onUpdateInvoice={(id, payload, ifMatch) =>
          submitAction("update-invoice", { id, payload, ifMatch })
        }
        onDeleteInvoice={(id) => submitAction("delete-invoice", { id })}
        onIssueInvoice={(id, ifMatch) => submitAction("issue-invoice", { id, ifMatch })}
        onMarkInvoicePaid={(id, payload, ifMatch) =>
          submitAction("mark-invoice-paid", { id, payload, ifMatch })
        }
        onChangeInvoicePaidDate={(id, payload, ifMatch) =>
          submitAction("change-invoice-paid-date", { id, payload, ifMatch })
        }
        onMarkInvoiceUnpaid={(id, ifMatch) => submitAction("mark-invoice-unpaid", { id, ifMatch })}
        onVoidInvoice={(id, ifMatch) => submitAction("void-invoice", { id, ifMatch })}
        onRestoreInvoice={(id, ifMatch) => submitAction("restore-invoice", { id, ifMatch })}
        onSyncInvoiceToTax={(id, ifMatch) => submitAction("sync-invoice-to-tax", { id, ifMatch })}
        onUpdateSettings={(payload, ifMatch) =>
          submitAction("update-settings", { payload, ifMatch })
        }
      />
    </>
  );
}

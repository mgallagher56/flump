/**
 * What the Work log and invoicing screen shows (E12 S23 PR B2): loading, an error with Try again
 * (a failed read never shows empty or £0), or ready with the engine's `selectInvoicingPage`
 * saved half and the soft-failing Making Tax Digital notice position.
 */
import { selectInvoicingPage } from "@flump/finance-engine/invoicing";
import type { InvoicingPageSaved } from "@flump/finance-engine/invoicing";
import { getUkCalendarDate } from "@flump/finance-engine/self-assessment";
import type { MtdIncomeTaxPosition } from "@flump/finance-engine/self-assessment";
import { useCallback, useMemo, useState } from "react";
import {
  useInvoicesQuery,
  useInvoicingSettingsQuery,
  useWorkLogsQuery,
} from "../../data/invoicing";
import type { AppInvoice, AppInvoicingSettings, AppWorkLogEntry } from "../../data/invoicing";
import { classifyApiError } from "../../data/problems";
import type { ApiProblem } from "../../data/problems";
import { useMtdNoticePosition } from "../tax/useMtdNoticePosition";

export type InvoicingDataState =
  | { status: "loading" }
  | { status: "error"; problem: ApiProblem; retry: () => void }
  | {
      status: "ready";
      settings: AppInvoicingSettings;
      workLogs: Array<AppWorkLogEntry>;
      invoices: Array<AppInvoice>;
      savedPage: InvoicingPageSaved<AppInvoice>;
      today: string;
      mtdPosition: MtdIncomeTaxPosition;
      refreshAll: () => Promise<void>;
    };

export function useInvoicingData({
  online = true,
  now = () => new Date(),
}: {
  online?: boolean;
  now?: () => Date;
} = {}): InvoicingDataState {
  const settings = useInvoicingSettingsQuery({ enabled: online });
  const workLogs = useWorkLogsQuery({ enabled: online });
  const invoices = useInvoicesQuery({ enabled: online });
  const [today] = useState(() => getUkCalendarDate(now()));
  const mtdPosition = useMtdNoticePosition({ online, today });

  const s = settings.data;
  const w = workLogs.data;
  const inv = invoices.data;

  const savedPage = useMemo(
    () => (s && w && inv ? selectInvoicingPage(s, w, inv, today) : null),
    [s, w, inv, today],
  );

  const refreshAll = useCallback(async () => {
    await Promise.all([settings.refetch(), workLogs.refetch(), invoices.refetch()]);
  }, [settings, workLogs, invoices]);

  const failed = [settings, workLogs, invoices].find(
    (q) => q.error && q.data === undefined && !q.isFetching,
  );
  if (failed) {
    const retry = () => {
      for (const q of [settings, workLogs, invoices]) {
        if (q.error) {
          void q.refetch();
        }
      }
    };
    return { status: "error", problem: classifyApiError(failed.error), retry };
  }

  if (!s || !w || !inv || !savedPage) {
    return { status: "loading" };
  }

  return {
    status: "ready",
    settings: s,
    workLogs: w,
    invoices: inv,
    savedPage,
    today,
    mtdPosition,
    refreshAll,
  };
}

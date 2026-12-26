import type { BusinessMoneyInDto, BusinessPaymentDto } from "@flump/api-contract";
import { WEB_EXPORT } from "@flump/copy/accountData";
import {
  BUSINESS_YEAR as COPY,
  businessPeriodProblems,
  businessYearFigures,
} from "@flump/copy/businessYear";
import { businessYear, lastTwelveMonths } from "@flump/finance-engine/business-money";
import type { BusinessPeriod } from "@flump/finance-engine/business-money";
import {
  Button,
  controlProps,
  DataList,
  Dialog,
  FormActions,
  FormField,
  InlineAlert,
  LiveRegion,
  TextInput,
} from "@repo/ui";
import { useRef, useState } from "react";
import type { FC, FormEvent } from "react";
import { useFormCheck } from "~/hooks/useFormCheck";
import { DownloadError } from "~/utils/downloadFile";
import { downloadYearPack } from "../../yearPack";
import { costForm } from "../BusinessCostDialog/BusinessCostDialog.styles";
import { rowLine } from "../BusinessView/BusinessView.styles";

export interface BusinessYearDialogProps {
  open: boolean;
  payments: ReadonlyArray<BusinessPaymentDto>;
  moneyIn: ReadonlyArray<BusinessMoneyInDto>;
  /** The person's own currency. */
  currency: string;
  today: string;
  onClose: () => void;
  /** Injected for tests and stories; defaults to the real download. */
  download?: (period: BusinessPeriod) => Promise<void>;
}

export const BusinessYearDialog: FC<BusinessYearDialogProps> = ({ open, onClose, ...form }) => (
  <Dialog
    id="business-year-form"
    open={open}
    size="sm"
    title={COPY.formTitle}
    onOpenChange={(next) => {
      if (!next) {
        onClose();
      }
    }}
  >
    <YearForm {...form} onClose={onClose} />
  </Dialog>
);

type DownloadState = "idle" | "pending" | "done" | "rate_limited" | "failed";

const YearForm: FC<Omit<BusinessYearDialogProps, "open">> = ({
  payments,
  moneyIn,
  currency,
  today,
  onClose,
  download = downloadYearPack,
}) => {
  const [period, setPeriod] = useState(() => lastTwelveMonths(today));
  const [state, setState] = useState<DownloadState>("idle");
  const inFlight = useRef(false);
  const { formRef, check, shown } = useFormCheck();
  const problems = businessPeriodProblems(period);
  const ready = !problems.from && !problems.to;

  const change = (next: Partial<BusinessPeriod>) => {
    setPeriod((now) => ({ ...now, ...next }));
    setState((now) => (now === "pending" ? now : "idle"));
  };
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    check();
    if (!ready || inFlight.current) {
      return;
    }
    inFlight.current = true;
    setState("pending");
    try {
      await download(period);
      setState("done");
    } catch (error) {
      setState(error instanceof DownloadError ? error.reason : "failed");
    } finally {
      inFlight.current = false;
    }
  };

  return (
    <form noValidate ref={formRef} className={costForm()} onSubmit={(e) => void submit(e)}>
      <FormField required error={shown(problems.from)} id="business-year-from" label={COPY.from}>
        {(field) => (
          <TextInput
            {...controlProps(field)}
            disabled={state === "pending"}
            type="date"
            value={period.from}
            onChange={(e) => change({ from: e.target.value })}
          />
        )}
      </FormField>
      <FormField
        required
        error={shown(problems.to)}
        hint={COPY.toHint}
        id="business-year-to"
        label={COPY.to}
      >
        {(field) => (
          <TextInput
            {...controlProps(field)}
            disabled={state === "pending"}
            type="date"
            value={period.to}
            onChange={(e) => change({ to: e.target.value })}
          />
        )}
      </FormField>
      {ready ? (
        <>
          <p className={rowLine()}>{COPY.holds}</p>
          <DataList
            items={businessYearFigures(businessYear({ payments, moneyIn }, period)).map((figure) =>
              "count" in figure
                ? {
                    id: figure.id,
                    label: figure.label,
                    valueDisplay: <span className={rowLine()}>{figure.count}</span>,
                  }
                : {
                    id: figure.id,
                    label: figure.label,
                    value: figure.amount,
                    valueProps: { currency, fractionDigits: 2 },
                  },
            )}
            label={COPY.holds}
          />
        </>
      ) : null}
      <p className={rowLine()}>{COPY.record}</p>
      <LiveRegion announceInitial debounceMs={0} message={state === "done" ? COPY.done : ""} />
      {state === "failed" || state === "rate_limited" ? (
        <InlineAlert tone="danger">
          {state === "failed" ? WEB_EXPORT.failed : WEB_EXPORT.rateLimited}
        </InlineAlert>
      ) : null}
      <FormActions>
        <Button type="button" variant="ghost" onClick={onClose}>
          {COPY.close}
        </Button>
        <Button id="business-year-download" pending={state === "pending"} type="submit">
          {state === "pending" ? COPY.pending : COPY.download}
        </Button>
      </FormActions>
    </form>
  );
};

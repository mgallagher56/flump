import { TAX_FORM_NOT_OPENED } from "@flump/copy/selfAssessment";
import type { MortgageRatePeriod, RateDatesTarget } from "@flump/finance-engine";
import { useOptionalToast } from "@repo/ui";
import { useState } from "react";
import type { ReactElement } from "react";
import { useFetcher } from "react-router";
import { useFetcherOutcome } from "~/features/feedback/hooks/useFetcherOutcome";
import { useLateComponent } from "~/hooks/useLateComponent";
import { versionField } from "~/services/conflict";
import { RATE_PERIODS_INTENT } from "../ratePeriodsIntent";
import { ratePeriodsDialogFile } from "../taxFormFiles";

/**
 * A buy-to-let mortgage's rate dates, opened from its interest estimate on the Self Assessment
 * page and on each income source's page. It owns its own fetcher, posting to the page's route, so
 * a save never mixes with a record's save; the page reloads after it and the estimate moves.
 */
export function useRatePeriodsEditor({ taxYear }: { taxYear: string }) {
  const fetcher = useFetcher();
  const [offer, setOffer] = useState<RateDatesTarget | null>(null);
  const toast = useOptionalToast()?.toast;
  const outcome = useFetcherOutcome(fetcher, { onSuccess: () => setOffer(null) });
  const {
    Late: RatePeriodsDialog,
    open: openLate,
    isSlow: openingSlowly,
  } = useLateComponent(ratePeriodsDialogFile.fetched, ratePeriodsDialogFile.fetch);

  const open = (next: RateDatesTarget) => {
    outcome.dismiss();
    openLate(
      () => setOffer(next),
      () => toast?.({ ...TAX_FORM_NOT_OPENED, tone: "danger" }),
    );
  };

  const save = (periods: Array<MortgageRatePeriod>) => {
    if (!offer || outcome.pending) {
      return;
    }
    outcome.begin();
    void fetcher.submit(
      {
        intent: RATE_PERIODS_INTENT,
        accountId: offer.accountId,
        // The account's saved version, so a change made elsewhere is not overwritten.
        ...versionField({ updatedAt: offer.accountVersion }),
        ratePeriods: JSON.stringify(periods),
      },
      { method: "POST" },
    );
  };

  const dialog: ReactElement | null = RatePeriodsDialog ? (
    <RatePeriodsDialog
      accountName={offer?.accountName ?? "Mortgage"}
      accountRatePct={offer?.accountRatePct ?? null}
      open={offer !== null}
      pending={outcome.pending}
      saveError={outcome.error}
      saved={offer?.ratePeriods ?? []}
      taxYear={taxYear}
      onOpenChange={(next) => {
        if (!next) {
          setOffer(null);
          outcome.dismiss();
        }
      }}
      onSave={save}
    />
  ) : null;

  return { open, openingSlowly, dialog };
}

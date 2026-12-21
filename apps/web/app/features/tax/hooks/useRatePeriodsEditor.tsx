import type { MortgageRatePeriod } from "@flump/finance-engine";
import { useState } from "react";
import type { ReactElement } from "react";
import { useFetcher } from "react-router";
import { useFetcherOutcome } from "~/features/feedback/hooks/useFetcherOutcome";
import { versionField } from "~/services/conflict";
import { RatePeriodsDialog } from "../components/RatePeriodsDialog/RatePeriodsDialog";
import type { CalculatedInterestOffer } from "../linkedAccounts";
import { RATE_PERIODS_INTENT } from "../ratePeriodsIntent";

/**
 * A buy-to-let mortgage's rate dates, opened from its interest estimate on the Self Assessment
 * page and on each income source's page. It owns its own fetcher, posting to the page's route, so
 * a save never mixes with a record's save; the page reloads after it and the estimate moves.
 */
export function useRatePeriodsEditor() {
  const fetcher = useFetcher();
  const [offer, setOffer] = useState<CalculatedInterestOffer | null>(null);
  const outcome = useFetcherOutcome(fetcher, { onSuccess: () => setOffer(null) });

  const open = (next: CalculatedInterestOffer) => {
    outcome.dismiss();
    setOffer(next);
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

  const dialog: ReactElement = (
    <RatePeriodsDialog
      accountName={offer?.accountName ?? "Mortgage"}
      accountRatePct={offer && Number.isFinite(offer.ratePct) ? offer.ratePct : null}
      open={offer !== null}
      pending={outcome.pending}
      saveError={outcome.error}
      saved={offer?.ratePeriods ?? []}
      onOpenChange={(next) => {
        if (!next) {
          setOffer(null);
          outcome.dismiss();
        }
      }}
      onSave={save}
    />
  );

  return { open, dialog };
}

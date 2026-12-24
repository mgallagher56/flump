import {
  CALCULATED_FIGURES,
  RATE_DATES,
  recordFromCalculatedFigure,
} from "@flump/copy/calculatedFigures";
import { RECORD_FORM } from "@flump/copy/selfAssessment";
import {
  calculatedInterestOffers,
  rateDatesOnlyMortgages,
} from "@flump/finance-engine/self-assessment";
import type {
  CalculatedInterestOffer,
  MortgageRatePeriod,
  RateDatesTarget,
  TaxSource,
} from "@flump/finance-engine/self-assessment";
import * as Crypto from "expo-crypto";
import { useMemo, useRef, useState } from "react";
import { Button } from "../../components/Button/Button";
import { CalculatedFigures } from "../../components/CalculatedFigures/CalculatedFigures";
import { InlineAlert } from "../../components/InlineAlert/InlineAlert";
import { RateDatesForm } from "../../components/RateDatesForm/RateDatesForm";
import { Screen } from "../../components/Screen/Screen";
import { SheetModal } from "../../components/SheetModal/SheetModal";
import { useSheetAnimation } from "../../components/SheetModal/useSheetAnimation";
import { CHECK_IN } from "../../copy/checkIn";
import { OFFLINE_EDITS } from "../../copy/offline";
import { useAccountWrites } from "../../data/accountWrites";
import { useAccountDetails } from "../../data/checkIn";
import { useTaxRecordWrites } from "../../data/taxRecords";
import type { AppTaxRecord } from "../../data/taxRecords";
import type { SelfAssessmentAccounts } from "../../features/tax/useSelfAssessmentData";

export interface FiguresToCheckProps {
  accounts: SelfAssessmentAccounts;
  records: ReadonlyArray<AppTaxRecord>;
  taxYear: string;
  /** One source's figures only, on its own page. All of them when left out. */
  source?: TaxSource;
  offline: boolean;
  /** A figure was added or rate dates were saved: what the page says. */
  onDone: (message: string) => void;
  testID: string;
}

const SOURCE_OF = { mortgage_interest: "rental", savings_interest: "savings" } as const;

/**
 * "Figures to check" with its data: each account's recorded months, the record a figure becomes and
 * the sheet of a mortgage's rate dates. The months are read only when there is an account interest
 * can be worked out from. A read that fails is said here and the rest of the page still works.
 */
export function FiguresToCheck({
  accounts,
  records,
  taxYear,
  source,
  offline,
  onDone,
  testID,
}: FiguresToCheckProps) {
  const wanted =
    source === undefined
      ? ["Mortgage", "Saving"]
      : source === "rental"
        ? ["Mortgage"]
        : source === "savings"
          ? ["Saving"]
          : [];
  const needed = accounts.some((a) => wanted.includes(a.type));
  const months = useAccountDetails({ enabled: needed && !offline });
  const figures = useMemo(() => {
    if (!needed || !months.data) {
      return null;
    }
    const rows = months.data;
    const input = {
      accounts: accounts.map((a) => ({ ...a, details: rows.filter((d) => d.accountId === a.id) })),
      records,
      taxYear,
    };
    return {
      offers: calculatedInterestOffers(input).filter(
        (offer) => source === undefined || SOURCE_OF[offer.kind] === source,
      ),
      rateDatesOnly: source === "savings" ? [] : rateDatesOnlyMortgages(input),
    };
  }, [needed, months.data, accounts, records, taxYear, source]);

  const recordWrites = useTaxRecordWrites();
  const [adding, setAdding] = useState<string | null>(null);
  const [addError, setAddError] = useState<string | null>(null);
  // One key for the same figure tried again, so an add that landed but timed out is not made twice.
  const lastAdd = useRef<{ body: string; key: string } | null>(null);
  const add = async (offer: CalculatedInterestOffer) => {
    if (adding !== null || offline) {
      return;
    }
    const record = recordFromCalculatedFigure(offer, taxYear);
    const body = JSON.stringify(record);
    const key = lastAdd.current?.body === body ? lastAdd.current.key : Crypto.randomUUID();
    lastAdd.current = { body, key };
    setAdding(offer.accountId);
    setAddError(null);
    const { result } = await recordWrites.add(record, key);
    setAdding(null);
    if (result === "saved") {
      lastAdd.current = null;
      onDone(RECORD_FORM.saved);
    } else {
      setAddError(RECORD_FORM.addFailed);
    }
  };

  const accountWrites = useAccountWrites();
  const animationType = useSheetAnimation();
  const [target, setTarget] = useState<RateDatesTarget | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const edit = (next: RateDatesTarget) => {
    setSaveError(null);
    setTarget(next);
  };
  const saveRates = async (ratePeriods: Array<MortgageRatePeriod>) => {
    if (!target || saving) {
      return;
    }
    setSaving(true);
    setSaveError(null);
    // The version now held, so a try after a conflict is made against the account as it is.
    const version =
      accounts.find((a) => a.id === target.accountId)?.updatedAt ?? target.accountVersion;
    const { status } = await accountWrites.update(target.accountId, { ratePeriods }, version);
    setSaving(false);
    if (status === "saved" || status === "kept") {
      setTarget(null);
      onDone(status === "kept" ? OFFLINE_EDITS.kept : RATE_DATES.saved);
      return;
    }
    setSaveError(status === "conflict" ? RECORD_FORM.conflict : RATE_DATES.failed);
  };

  if (needed && months.isError && !months.data && !months.isFetching) {
    return (
      <>
        <InlineAlert
          haptic={false}
          tone="info"
          message={CALCULATED_FIGURES.loadError}
          testID={`${testID}-load-error`}
        />
        <Button
          label={CHECK_IN.tryAgain}
          variant="outline"
          size="sm"
          testID={`${testID}-retry`}
          onPress={() => void months.refetch()}
        />
      </>
    );
  }
  if (!figures) {
    return null;
  }
  return (
    <>
      {addError ? <InlineAlert message={addError} testID={`${testID}-add-error`} /> : null}
      <CalculatedFigures
        offers={figures.offers}
        rateDatesOnly={figures.rateDatesOnly}
        taxYear={taxYear}
        adding={adding}
        onAdd={(offer) => void add(offer)}
        onEditRateDates={edit}
        testID={testID}
      />
      <SheetModal
        visible={target !== null}
        animationType={animationType}
        presentationStyle="pageSheet"
        onRequestClose={saving ? undefined : () => setTarget(null)}
      >
        {target ? (
          <Screen testID="rate-dates-sheet" keyboardAware sheet>
            <RateDatesForm
              target={target}
              taxYear={taxYear}
              saving={saving}
              error={saveError}
              offline={offline}
              onSave={(periods) => void saveRates(periods)}
              onCancel={() => setTarget(null)}
            />
          </Screen>
        ) : null}
      </SheetModal>
    </>
  );
}

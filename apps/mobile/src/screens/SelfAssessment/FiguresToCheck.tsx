import {
  CALCULATED_FIGURES,
  RATE_DATES,
  recordFromCalculatedFigure,
} from "@flump/copy/calculatedFigures";
import { RECORD_FORM } from "@flump/copy/selfAssessment";
import {
  calculatedInterestOffers,
  rateDatesOnlyMortgages,
  rateDatesTargetFor,
} from "@flump/finance-engine/self-assessment";
import type {
  CalculatedInterestOffer,
  MortgageRatePeriod,
  RateDatesTarget,
  TaxSource,
} from "@flump/finance-engine/self-assessment";
import { useMemo, useState } from "react";
import { Button } from "../../components/Button/Button";
import { CalculatedFigures } from "../../components/CalculatedFigures/CalculatedFigures";
import { InlineAlert } from "../../components/InlineAlert/InlineAlert";
import { RateDatesForm } from "../../components/RateDatesForm/RateDatesForm";
import { Screen } from "../../components/Screen/Screen";
import { SheetModal } from "../../components/SheetModal/SheetModal";
import { useSheetAnimation } from "../../components/SheetModal/useSheetAnimation";
import type { ToastTone } from "../../components/Toast/Toast";
import { CHECK_IN } from "../../copy/checkIn";
import { OFFLINE_EDITS } from "../../copy/offline";
import { useAccountWrites } from "../../data/accountWrites";
import { useAccountDetails, useReadAccounts } from "../../data/checkIn";
import { useTaxRecordWrites } from "../../data/taxRecords";
import type { AppTaxRecord } from "../../data/taxRecords";
import type { SelfAssessmentAccounts } from "../../features/tax/useSelfAssessmentData";
import type { FiguresInProgress } from "./useFiguresInProgress";

export interface FiguresToCheckProps {
  accounts: SelfAssessmentAccounts;
  records: ReadonlyArray<AppTaxRecord>;
  taxYear: string;
  source?: TaxSource;
  offline: boolean;
  onDone: (message: string, tone?: ToastTone) => void;
  progress: FiguresInProgress;
  testID: string;
}

const sameRates = (a: RateDatesTarget, b: RateDatesTarget) =>
  JSON.stringify(a.ratePeriods) === JSON.stringify(b.ratePeriods);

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
  progress: { adding, setAdding, addError, setAddError, opened, setOpened },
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
  const add = async (offer: CalculatedInterestOffer) => {
    if (adding !== null || offline) {
      return;
    }
    const record = recordFromCalculatedFigure(offer, taxYear);
    setAdding(offer.accountId);
    setAddError(null);
    const { result, alreadyAdded } = await recordWrites.add(record);
    setAdding(null);
    if (result === "saved") {
      onDone(RECORD_FORM.saved);
    } else if (alreadyAdded) {
      onDone(RECORD_FORM.alreadyAdded, "notice");
    } else {
      setAddError({ taxYear, message: RECORD_FORM.addFailed });
    }
  };

  const accountWrites = useAccountWrites();
  const animationType = useSheetAnimation();
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const edit = (next: RateDatesTarget) => {
    setSaveError(null);
    setOpened({ ...next, reloads: 0 });
  };
  const readAccounts = useReadAccounts();
  const readAgain = (accountId: string) => {
    const account = readAccounts().find((a) => a.id === accountId);
    return account ? rateDatesTargetFor(account) : null;
  };
  const close = () => setOpened(null);
  const saveRates = async (ratePeriods: Array<MortgageRatePeriod>) => {
    if (!opened || saving) {
      return;
    }
    setSaving(true);
    setSaveError(null);
    const saveOver = async (version: string | null) =>
      (await accountWrites.update(opened.accountId, { ratePeriods }, version)).status;
    let status = await saveOver(opened.accountVersion);
    let latest = status === "conflict" ? readAgain(opened.accountId) : null;
    if (latest && sameRates(latest, opened) && latest.accountVersion !== opened.accountVersion) {
      status = await saveOver(latest.accountVersion);
      latest = status === "conflict" ? readAgain(opened.accountId) : null;
    }
    setSaving(false);
    if (status === "saved" || status === "kept") {
      close();
      onDone(status === "kept" ? OFFLINE_EDITS.kept : RATE_DATES.saved);
      return;
    }
    if (latest && !sameRates(latest, opened)) {
      setOpened({ ...latest, reloads: opened.reloads + 1 });
      setSaveError(RECORD_FORM.conflict);
      return;
    }
    setSaveError(RATE_DATES.failed);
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
      {addError ? (
        <InlineAlert
          message={
            addError.taxYear === taxYear
              ? addError.message
              : `${addError.taxYear}: ${addError.message}`
          }
          testID={`${testID}-add-error`}
        />
      ) : null}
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
        visible={opened !== null}
        animationType={animationType}
        presentationStyle="pageSheet"
        onRequestClose={saving ? undefined : close}
        form={opened?.reloads}
      >
        {opened ? (
          <Screen testID="rate-dates-sheet" keyboardAware sheet>
            <RateDatesForm
              key={opened.reloads}
              target={opened}
              taxYear={taxYear}
              saving={saving}
              error={saveError}
              offline={offline}
              onSave={(periods) => void saveRates(periods)}
              onCancel={close}
            />
          </Screen>
        ) : null}
      </SheetModal>
    </>
  );
}

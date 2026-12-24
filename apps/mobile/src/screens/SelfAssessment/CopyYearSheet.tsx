import { COPY_TAX_YEAR, copiedPart, recordsCopied } from "@flump/copy/taxYearTools";
import type { CopyTaxYearRequest } from "@flump/finance-engine/self-assessment";
import { useState } from "react";
import { CopyTaxYearForm } from "../../components/CopyTaxYearForm/CopyTaxYearForm";
import { Screen } from "../../components/Screen/Screen";
import { SheetModal } from "../../components/SheetModal/SheetModal";
import { useSheetAnimation } from "../../components/SheetModal/useSheetAnimation";
import { useTaxRecordWrites } from "../../data/taxRecords";
import type { AppTaxRecord } from "../../data/taxRecords";

export interface CopyYearSheetProps {
  open: boolean;
  records: ReadonlyArray<AppTaxRecord>;
  years: ReadonlyArray<string>;
  currentTaxYear: string;
  /** The year the page shows. */
  taxYear: string;
  offline: boolean;
  onClose: () => void;
  /** Every record was copied: what the page says. */
  onDone: (message: string) => void;
}

/** "Copy from last year" in a sheet. A copy that stops part way says how many records landed. */
export function CopyYearSheet({
  open,
  records,
  years,
  currentTaxYear,
  taxYear,
  offline,
  onClose,
  onDone,
}: CopyYearSheetProps) {
  const { copyYear } = useTaxRecordWrites();
  const animationType = useSheetAnimation();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const close = () => {
    setError(null);
    onClose();
  };
  const copy = async (request: CopyTaxYearRequest, targetYear: string) => {
    setSaving(true);
    setError(null);
    const total = request.records.length;
    const { result, done } = await copyYear(request);
    setSaving(false);
    if (result === "saved") {
      onDone(recordsCopied(total, targetYear));
    } else {
      setError(done > 0 ? copiedPart(done, total) : COPY_TAX_YEAR.failed);
    }
  };
  return (
    <SheetModal
      visible={open}
      animationType={animationType}
      presentationStyle="pageSheet"
      onRequestClose={saving ? undefined : close}
    >
      {open ? (
        <Screen testID="copy-tax-year-sheet" keyboardAware sheet>
          <CopyTaxYearForm
            records={records}
            years={years}
            currentTaxYear={currentTaxYear}
            taxYear={taxYear}
            saving={saving}
            error={error}
            offline={offline}
            onCopy={(request, targetYear) => void copy(request, targetYear)}
            onCancel={close}
          />
        </Screen>
      ) : null}
    </SheetModal>
  );
}

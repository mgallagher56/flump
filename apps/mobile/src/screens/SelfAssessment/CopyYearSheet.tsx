import { COPY_TAX_YEAR, copiedPart, recordsCopied } from "@flump/copy/taxYearTools";
import type { CopyTaxYearRequest } from "@flump/finance-engine/self-assessment";
import { useState } from "react";
import { CopyTaxYearForm } from "../../components/CopyTaxYearForm/CopyTaxYearForm";
import { Screen } from "../../components/Screen/Screen";
import { SheetModal } from "../../components/SheetModal/SheetModal";
import { useSheetAnimation } from "../../components/SheetModal/useSheetAnimation";
import { useTaxRecordWrites } from "../../data/taxRecords";
import type { AppTaxRecord } from "../../data/taxRecords";
import type { CopyYearChoice } from "../../data/unansweredTaxWrites";

export interface CopyYearSheetProps {
  open: boolean;
  records: ReadonlyArray<AppTaxRecord>;
  years: ReadonlyArray<string>;
  currentTaxYear: string;
  taxYear: string;
  offline: boolean;
  onClose: () => void;
  onDone: (message: string) => void;
}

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
  const writes = useTaxRecordWrites();
  const animationType = useSheetAnimation();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const close = () => {
    setError(null);
    onClose();
  };
  const copy = async (request: CopyTaxYearRequest, targetYear: string, choice: CopyYearChoice) => {
    setSaving(true);
    setError(null);
    const total = request.records.length;
    const { result, done } = await writes.copyYear(request, choice);
    setSaving(false);
    if (result === "saved") {
      onDone(recordsCopied(total, targetYear));
    } else if (result === "already-copied") {
      setError(COPY_TAX_YEAR.alreadyCopied);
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
            onCopy={(request, targetYear, choice) => void copy(request, targetYear, choice)}
            onCancel={close}
          />
        </Screen>
      ) : null}
    </SheetModal>
  );
}

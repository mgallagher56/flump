import { BUSINESS_YEAR as COPY } from "@flump/copy/businessYear";
import { Download } from "@flump/icons/web";
import { Button, PageSection } from "@repo/ui";
import { lazy, Suspense, useState } from "react";
import type { FC } from "react";
import type { BusinessYearDialogProps } from "../BusinessYearDialog/BusinessYearDialog";

const BusinessYearDialog = lazy(async () => {
  const dialog = await import("../BusinessYearDialog/BusinessYearDialog");
  return { default: dialog.BusinessYearDialog };
});

export type BusinessAccountantProps = Omit<BusinessYearDialogProps, "open" | "onClose">;

export const BusinessAccountant: FC<BusinessAccountantProps> = (props) => {
  const [open, setOpen] = useState<boolean | null>(null);
  if (props.payments.length === 0 && props.moneyIn.length === 0) {
    return null;
  }
  return (
    <PageSection
      action={
        <Button id="business-year-open" size="sm" variant="outline" onClick={() => setOpen(true)}>
          {COPY.open}
        </Button>
      }
      description={COPY.description}
      domain="budget"
      icon={Download}
      id="business-accountant"
      title={COPY.title}
    >
      {open === null ? null : (
        <Suspense fallback={null}>
          <BusinessYearDialog {...props} open={open} onClose={() => setOpen(false)} />
        </Suspense>
      )}
    </PageSection>
  );
};

/** A form's own file, kept once it has arrived. After a failure the next call asks for it again. */
const formFile = <Form>(load: () => Promise<Form>) => {
  let arrived: Form | null = null;
  return {
    fetched: (): Form | null => arrived,
    fetch: async (): Promise<Form> => {
      const form = await load();
      arrived = form;
      return form;
    },
  };
};

export const taxRecordDialogFile = formFile(async () => {
  const module = await import("./components/TaxRecordDialog/TaxRecordDialog");
  return module.TaxRecordDialog;
});

export const pensionPaymentDialogFile = formFile(async () => {
  const module = await import("./components/PensionPaymentDialog/PensionPaymentDialog");
  return module.PensionPaymentDialog;
});

export const ratePeriodsDialogFile = formFile(async () => {
  const module = await import("./components/RatePeriodsDialog/RatePeriodsDialog");
  return module.RatePeriodsDialog;
});

import { BusinessPayments } from "../components/BusinessPayments/BusinessPayments";
import type { BusinessPageBody } from "../pageBody";

export const paymentsBody: BusinessPageBody = (kit) => (
  <>
    {kit.owed}
    <BusinessPayments
      addPayment={kit.adds.payment}
      currency={kit.currency}
      money={kit.money}
      nameOf={kit.nameOf}
      payments={kit.payments}
      today={kit.today}
      onOpen={(item) => kit.forms.edit({ of: "payment", item })}
    />
  </>
);

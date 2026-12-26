import { BusinessMoneyIn } from "../components/BusinessMoneyIn/BusinessMoneyIn";
import type { BusinessPageBody } from "../pageBody";

export const moneyInBody: BusinessPageBody = (kit) => (
  <BusinessMoneyIn
    addMoneyIn={kit.adds["money-in"]}
    currency={kit.currency}
    money={kit.money}
    moneyIn={kit.moneyIn}
    payments={kit.payments}
    today={kit.today}
    onOpen={(item) => kit.forms.edit({ of: "money-in", item })}
  />
);

import { DebtSectionPage } from "../../../src/navigation/sectionPages";
import { useOnBarTab } from "../../../src/navigation/useOnBarTab";

/** Cards and loans when picked as one of the phone bar's three middle tabs; off the bar, `/page/debt`. */
export default function DebtTab() {
  return useOnBarTab("debt") ? <DebtSectionPage /> : null;
}

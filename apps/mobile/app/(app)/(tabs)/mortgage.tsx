import { MortgageSectionPage } from "../../../src/navigation/sectionPages";
import { useOnBarTab } from "../../../src/navigation/useOnBarTab";

/** Your mortgage when picked as one of the phone bar's three middle tabs; off the bar, `/page/mortgage`. */
export default function MortgageTab() {
  return useOnBarTab("mortgage") ? <MortgageSectionPage /> : null;
}

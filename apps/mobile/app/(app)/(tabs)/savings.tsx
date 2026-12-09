import { SavingsSectionPage } from "../../../src/navigation/sectionPages";
import { useOnBarTab } from "../../../src/navigation/useOnBarTab";

/** Your savings when picked as one of the phone bar's three middle tabs; off the bar, `/page/savings`. */
export default function SavingsTab() {
  return useOnBarTab("savings") ? <SavingsSectionPage /> : null;
}

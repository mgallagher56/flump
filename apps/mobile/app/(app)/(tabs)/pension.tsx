import { PensionSectionPage } from "../../../src/navigation/sectionPages";
import { useOnBarTab } from "../../../src/navigation/useOnBarTab";

/** Your pension when picked as one of the phone bar's three middle tabs; off the bar, `/page/pension`. */
export default function PensionTab() {
  return useOnBarTab("pension") ? <PensionSectionPage /> : null;
}

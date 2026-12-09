import { RetirementSectionPage } from "../../../src/navigation/sectionPages";
import { useOnBarTab } from "../../../src/navigation/useOnBarTab";

/** Your retirement when picked as one of the phone bar's three middle tabs; off the bar, `/page/retirement`. */
export default function RetirementTab() {
  return useOnBarTab("retirement") ? <RetirementSectionPage /> : null;
}

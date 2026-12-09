import { SelfAssessmentSectionPage } from "../../../src/navigation/sectionPages";
import { useOnBarTab } from "../../../src/navigation/useOnBarTab";

/** Self Assessment when picked as one of the phone bar's three middle tabs; off the bar, `/page/tax`. */
export default function TaxTab() {
  return useOnBarTab("tax") ? <SelfAssessmentSectionPage /> : null;
}

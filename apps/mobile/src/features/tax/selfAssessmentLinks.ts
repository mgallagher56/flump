import type { TaxSource } from "@flump/finance-engine/self-assessment";
import { router } from "expo-router";
import {
  saAllowanceComparisonWebRoute,
  SET_UP_WEB_ROUTE,
  selfAssessmentWebRoute,
  webLink,
} from "../../navigation/shell";
import type { Shell } from "../../navigation/shell";
import type { SelfAssessmentLinks } from "../../screens/SelfAssessment";

/** The website pages both Self Assessment routes link to (S13). */
export const selfAssessmentLinks = (shell: Shell): SelfAssessmentLinks => ({
  setUp: webLink(shell, SET_UP_WEB_ROUTE),
  website: (route) => webLink(shell, route),
  yearRoute: selfAssessmentWebRoute,
  sourceRoute: saAllowanceComparisonWebRoute,
});

/** Opens an income source's page on a tax year (`flump://self-assessment/<source>?year=`). */
export const openSelfAssessmentSource = (source: TaxSource, year: string) =>
  router.push({ pathname: "/self-assessment/[source]", params: { source, year } });

import type { TaxSource } from "@flump/finance-engine/self-assessment";
import { router } from "expo-router";

/** Opens an income source's page on a tax year (`flump://self-assessment/<source>?year=`). */
export const openSelfAssessmentSource = (source: TaxSource, year: string) =>
  router.push({ pathname: "/self-assessment/[source]", params: { source, year } });

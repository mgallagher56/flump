import { SELF_ASSESSMENT_SOURCE_ORDER } from "@flump/finance-engine/self-assessment";
import type { TaxSource } from "@flump/finance-engine/self-assessment";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { SOURCE_LABEL } from "../../../src/copy/selfAssessment";
import {
  openSelfAssessmentSource,
  selfAssessmentLinks,
} from "../../../src/features/tax/selfAssessmentLinks";
import { useOpenTab } from "../../../src/navigation/openTab";
import { useShell } from "../../../src/navigation/shell";
import { PageNotFound } from "../../../src/screens/PageNotFound/PageNotFound";
import { SelfAssessmentSource } from "../../../src/screens/SelfAssessmentSource/SelfAssessmentSource";

/** Web's `isSourcePageSource`: an income source with its own page. */
const isSource = (value: string | undefined): value is TaxSource =>
  (SELF_ASSESSMENT_SOURCE_ORDER as ReadonlyArray<string>).includes(value ?? "");

/**
 * One income source's Self Assessment page (E12 S13), also opened by
 * `flump://self-assessment/<source>?year=2026-27`, as web's `/app/self-assessment/<source>`. An
 * unknown source gets one way back, to More.
 */
export default function SelfAssessmentSourceRoute() {
  const shell = useShell();
  const openTab = useOpenTab();
  const { source, year } = useLocalSearchParams<{ source: string; year?: string }>();
  if (!isSource(source)) {
    return (
      <>
        <Stack.Screen options={{ title: "" }} />
        <PageNotFound way="more" onGo={() => openTab("/more")} />
      </>
    );
  }
  return (
    <>
      <Stack.Screen options={{ title: SOURCE_LABEL[source] }} />
      <SelfAssessmentSource
        source={source}
        yearParam={year}
        onSignOut={shell.signOut}
        marketingOrigin={shell.marketingOrigin}
        links={selfAssessmentLinks(shell)}
        onOpenSource={openSelfAssessmentSource}
        onOpenPay={() => openTab("/pay")}
        onOpenAccounts={() => openTab("/accounts")}
        onOpenInvoicing={() =>
          router.push({ pathname: "/page/[key]", params: { key: "invoicing" } })
        }
      />
    </>
  );
}

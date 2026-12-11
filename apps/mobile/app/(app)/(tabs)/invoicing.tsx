import { router, useLocalSearchParams } from "expo-router";
import { InvoicingReading } from "../../../src/navigation/sectionPages";
import { useShell } from "../../../src/navigation/shell";
import { useOnBarTab } from "../../../src/navigation/useOnBarTab";
import { Invoicing } from "../../../src/screens/Invoicing/Invoicing";

/**
 * Work log and invoicing when picked as one of the phone bar's three middle tabs; off the bar,
 * `/page/invoicing`. `log` (Home's "Log work") opens the add sheet.
 */
export default function InvoicingTab() {
  const shell = useShell();
  const { log } = useLocalSearchParams<{ log?: string }>();
  return useOnBarTab("invoicing") ? (
    <InvoicingReading>
      <Invoicing
        onSignOut={shell.signOut}
        marketingOrigin={shell.marketingOrigin}
        logRequest={log}
        onLogHandled={() => router.setParams({ log: undefined })}
        onOpenSelfAssessment={() =>
          router.push({ pathname: "/page/[key]", params: { key: "tax" } })
        }
      />
    </InvoicingReading>
  ) : null;
}

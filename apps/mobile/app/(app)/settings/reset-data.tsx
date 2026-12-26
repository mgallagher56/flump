import { WEB_RESET } from "@flump/copy/accountData";
import { router, Stack } from "expo-router";
import { useShell } from "../../../src/navigation/shell";
import { ResetFinancialData } from "../../../src/screens/ResetFinancialData/ResetFinancialData";

/** "Delete your financial data" (E12 S15): once every row is gone, setup starts again. */
export default function ResetDataRoute() {
  const shell = useShell();
  return (
    <>
      <Stack.Screen options={{ title: WEB_RESET.heading }} />
      <ResetFinancialData
        offline={shell.offline}
        onReset={() => router.replace("/onboarding")}
        onOpenBusiness={() => router.push("/business/people")}
      />
    </>
  );
}

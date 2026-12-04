import { router, Stack, useLocalSearchParams } from "expo-router";
import { PAY_RISE_SLUG, payRiseHandOverFromParams } from "../../../src/navigation/payRiseHandOver";
import type { PayRiseHandOverRouteParams } from "../../../src/navigation/payRiseHandOver";
import { useShell, webLink } from "../../../src/navigation/shell";
import { findTool, toolWebRoute } from "../../../src/navigation/toolItems";
import { Calculator } from "../../../src/screens/Calculator";
import { PageNotFound } from "../../../src/screens/PageNotFound";

/**
 * One calculator (E12 S14), also opened by `flump://calculators/<slug>`, as web's `/tools/<slug>`.
 * The header carries the tool's one name. Nothing is read, so it is not wrapped in
 * `OfflineReading`: offline, it works the same (ruling 7). An unknown slug gets the not-found page
 * with one way back, to More, where the Calculators list is. Opened from Pay, the pay rise tool's
 * params carry the saved pay details it starts from (ruling 6); from anywhere else it has none.
 */
export default function CalculatorRoute() {
  const shell = useShell();
  const params = useLocalSearchParams<{ slug: string } & PayRiseHandOverRouteParams>();
  const { slug } = params;
  const tool = findTool(slug ?? "");
  if (!tool) {
    return (
      <>
        <Stack.Screen options={{ title: "" }} />
        <PageNotFound way="more" onGo={() => router.navigate("/more")} />
      </>
    );
  }
  return (
    <>
      <Stack.Screen options={{ title: tool.title }} />
      <Calculator
        key={tool.slug}
        slug={tool.slug}
        guide={webLink(shell, toolWebRoute(tool.slug))}
        fromPay={tool.slug === PAY_RISE_SLUG ? payRiseHandOverFromParams(params) : undefined}
      />
    </>
  );
}

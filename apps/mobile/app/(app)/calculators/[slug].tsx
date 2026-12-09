import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { useOpenTab } from "../../../src/navigation/openTab";
import {
  clearPayRiseHandOver,
  PAY_RISE_SLUG,
  peekPayRiseHandOver,
} from "../../../src/navigation/payRiseHandOver";
import { useShell, webLink } from "../../../src/navigation/shell";
import { findTool, toolWebRoute } from "../../../src/navigation/toolItems";
import { Calculator } from "../../../src/screens/Calculator/Calculator";
import { PageNotFound } from "../../../src/screens/PageNotFound/PageNotFound";

/**
 * One calculator (E12 S14), also opened by `flump://calculators/<slug>`, as web's `/tools/<slug>`.
 * The header carries the tool's one name. Nothing is read, so it is not wrapped in
 * `OfflineReading`: offline, it works the same (ruling 7). An unknown slug gets the not-found page
 * with one way back, to More, where the Calculators list is. Opened from Pay, the pay rise tool
 * takes the saved pay details Pay left in memory, once (ruling 6); a link's params never seed it.
 */
export default function CalculatorRoute() {
  const shell = useShell();
  const openTab = useOpenTab();
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const tool = findTool(slug ?? "");
  const isPayRise = tool?.slug === PAY_RISE_SLUG;
  // Read as it first renders, taken once it has opened: the next visit finds nothing.
  const [fromPay] = useState(() => (isPayRise ? peekPayRiseHandOver() : undefined));
  useEffect(() => {
    if (isPayRise) {
      clearPayRiseHandOver();
    }
  }, [isPayRise]);
  if (!tool) {
    return (
      <>
        <Stack.Screen options={{ title: "" }} />
        <PageNotFound way="more" onGo={() => openTab("/more")} />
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
        fromPay={fromPay}
      />
    </>
  );
}

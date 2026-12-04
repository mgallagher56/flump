import { router, Stack, useLocalSearchParams } from "expo-router";
import { useShell, webLink } from "../../../src/navigation/shell";
import { findTool, toolWebRoute } from "../../../src/navigation/toolItems";
import { Calculator } from "../../../src/screens/Calculator";
import { PageNotFound } from "../../../src/screens/PageNotFound";

/**
 * One calculator (E12 S14), also opened by `flump://calculators/<slug>`, as web's `/tools/<slug>`.
 * The header carries the tool's one name. Nothing is read, so it is not wrapped in
 * `OfflineReading`: offline, it works the same (ruling 7). An unknown slug gets the not-found page
 * with one way back, to More, where the Calculators list is.
 */
export default function CalculatorRoute() {
  const shell = useShell();
  const { slug } = useLocalSearchParams<{ slug: string }>();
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
      />
    </>
  );
}

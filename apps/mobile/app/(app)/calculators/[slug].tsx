import { usesUkRules } from "@flump/api-contract";
import { Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { useUkRules } from "../../../src/country/ukRules";
import { useHouseholdChildBenefit } from "../../../src/data/household";
import { useProfile } from "../../../src/data/profile";
import { useOpenTab } from "../../../src/navigation/openTab";
import {
  clearPayRiseHandOver,
  PAY_RISE_SLUG,
  peekPayRiseHandOver,
} from "../../../src/navigation/payRiseHandOver";
import { usePhoneTabs } from "../../../src/navigation/phoneTabs";
import {
  isQuickActionAvailable,
  useAddChildcareToBudget,
} from "../../../src/navigation/quickActions";
import { useShell, webLink } from "../../../src/navigation/shell";
import { findTool, toolWebRoute } from "../../../src/navigation/toolItems";
import { Calculator } from "../../../src/screens/Calculator/Calculator";
import { PageNotFound } from "../../../src/screens/PageNotFound/PageNotFound";

/**
 * One calculator (E12 S14), also opened by `flump://calculators/<slug>`, as web's `/tools/<slug>`.
 * The header carries the tool's one name. Nothing it needs is read, so it is not wrapped in
 * `OfflineReading`: offline, it works (ruling 7). Online, the pay rise tool alone also asks whose
 * saved income is higher in the person's household (E34 C6), as web's page does signed in, and
 * holds their own comparison switch, which web has in Settings; with no
 * answer it is as it is for one person. An unknown slug gets the not-found page
 * with one way back, to More, where the Calculators list is. Opened from Pay, the pay rise tool
 * takes the saved pay details Pay left in memory, once (ruling 6); a link's params never seed it.
 * The childcare tool alone can hand its cost to Budget's add sheet, for the person to save there.
 */
export default function CalculatorRoute() {
  const shell = useShell();
  const openTab = useOpenTab();
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const tool = findTool(slug ?? "");
  const isPayRise = tool?.slug === PAY_RISE_SLUG;
  // Read as it first renders, taken once it has opened: the next visit finds nothing.
  const [fromPay] = useState(() => (isPayRise ? peekPayRiseHandOver() : undefined));
  const enabled = isPayRise && !shell.offline;
  const household = useHouseholdChildBenefit({ enabled });
  // Offered under UK rules only, once the country is known, but never taken from someone already
  // sharing who reaches this page.
  const profile = useProfile({ enabled }).data;
  const offered = profile !== undefined && usesUkRules(profile?.country);
  const sharing = offered || household.sharing?.shares ? household.sharing : null;
  const addChildcare = useAddChildcareToBudget();
  // Budget is open to this person and not switched off, as for the "Add an expense" quick action.
  // It takes no add from a link while offline, and the rules and pounds here are the UK's.
  const tabs = usePhoneTabs();
  const canAddExpense = isQuickActionAvailable(tabs.profile.data?.enabledPages, "addExpense", {
    features: tabs.features,
    country: tabs.profile.data?.country,
  });
  const ukRules = useUkRules();
  const canAddToBudget = !shell.offline && canAddExpense && ukRules;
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
        householdHigherIncome={household.higherIncome}
        incomeComparison={sharing}
        onAddToBudget={canAddToBudget ? addChildcare : undefined}
      />
    </>
  );
}

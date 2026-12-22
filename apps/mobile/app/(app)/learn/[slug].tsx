import { getLearnGuide, isLearnSlug } from "@repo/ui/learn";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useOpenTab } from "../../../src/navigation/openTab";
import { isAreaOpen } from "../../../src/navigation/pageSwitches";
import { usePhoneTabs } from "../../../src/navigation/phoneTabs";
import { openTool } from "../../../src/navigation/sectionPages";
import { LearnGuide } from "../../../src/screens/LearnGuide/LearnGuide";
import { PageNotFound } from "../../../src/screens/PageNotFound/PageNotFound";

/**
 * One money guide, also opened by `flump://learn/<slug>`, as web's `/learn/<slug>`. The header
 * carries the guide's one name. Nothing is read, so it is not wrapped in `OfflineReading`. An
 * unknown slug gets the not-found page with one way back, to More, where Money guides is. A
 * calculator link is left out while that area is not open to this person (rollout flags), as on web.
 */
export default function LearnGuideRoute() {
  const openTab = useOpenTab();
  const { features, profile } = usePhoneTabs();
  const { slug } = useLocalSearchParams<{ slug: string }>();
  if (!isLearnSlug(slug)) {
    return (
      <>
        <Stack.Screen options={{ title: "" }} />
        <PageNotFound way="more" onGo={() => openTab("/more")} />
      </>
    );
  }
  const guide = getLearnGuide(slug);
  return (
    <>
      <Stack.Screen options={{ title: guide.title }} />
      <LearnGuide
        key={guide.slug}
        guide={guide}
        onOpenTool={openTool}
        onOpenHelp={() => router.push({ pathname: "/page/[key]", params: { key: "moneyHelp" } })}
        showCalculators={isAreaOpen({ features, country: profile.data?.country }, "calculators")}
      />
    </>
  );
}

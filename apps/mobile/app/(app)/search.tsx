import { usesUkRules } from "@flump/api-contract";
import { APP_SEARCH } from "@flump/copy/help/appSearch";
import { router } from "expo-router";
import { useMemo } from "react";
import { AreaGate } from "../../src/navigation/areaGate";
import { openHelpArticle, useHelpArticles } from "../../src/navigation/helpPages";
import { learnGuidePath } from "../../src/navigation/learnItems";
import { useOpenPage } from "../../src/navigation/openPage";
import { useOpenTab } from "../../src/navigation/openTab";
import { usePhoneTabs } from "../../src/navigation/phoneTabs";
import { recentPages } from "../../src/navigation/recentPages";
import { placesAt, searchPlaces } from "../../src/navigation/searchPlaces";
import type { SearchPlace } from "../../src/navigation/searchPlaces";
import { useHouseholdListed } from "../../src/navigation/settingsPages";
import { useShell } from "../../src/navigation/shell";
import { useSpaces } from "../../src/navigation/spaces";
import { Search } from "../../src/screens/Search/Search";

const MOST_RECENT = 3;

const close = () => (router.canGoBack() ? router.back() : router.replace("/more"));

export default function SearchRoute() {
  const { profile, features } = usePhoneTabs();
  const { hasBusiness } = useSpaces();
  const household = useHouseholdListed();
  const { offline } = useShell();
  const enabledPages = profile.data?.enabledPages;
  const country = profile.data?.country;
  const places = useMemo(
    () => searchPlaces({ enabledPages, features, country, hasBusiness, household }),
    [enabledPages, features, country, hasBusiness, household],
  );
  const recent = placesAt(places, recentPages()).slice(0, MOST_RECENT);
  const articles = useHelpArticles();
  const openPage = useOpenPage();
  const openTab = useOpenTab();
  const openPlace = (place: SearchPlace) => {
    if (place.href) {
      router.push(place.href);
    } else if (place.key === "home") {
      openTab("/");
    } else if (place.key === "profile") {
      router.push("/profile");
    } else {
      openPage(place.key);
    }
  };
  return (
    <AreaGate pageKey="search">
      <Search
        places={places}
        recent={recent}
        articles={articles}
        showGuides={usesUkRules(country)}
        onOpenPlace={openPlace}
        onOpenArticle={openHelpArticle}
        onOpenGuide={(slug) => router.push(learnGuidePath(slug))}
        onOpenTopic={(topic) => router.push({ pathname: "/help/topic/[topic]", params: { topic } })}
        onTellUs={
          offline
            ? undefined
            : (typed) =>
                router.push({
                  pathname: "/feedback",
                  params: { from: "search", message: APP_SEARCH.missingMessage(typed) },
                })
        }
        onClose={close}
      />
    </AreaGate>
  );
}

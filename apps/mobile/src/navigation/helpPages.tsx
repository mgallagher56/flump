import type { HelpArticle } from "@flump/copy/help/article";
import { router } from "expo-router";
import { useMemo } from "react";
import { phoneHelpArticles } from "./helpItems";
import { isPagePath } from "./nativeIntent";
import { useOpenTab } from "./openTab";
import { tabKeyForPath, usePhoneTabs } from "./phoneTabs";

export function useHelpArticles(): ReadonlyArray<HelpArticle> {
  const { features, profile } = usePhoneTabs();
  const country = profile.data?.country;
  return useMemo(() => phoneHelpArticles({ features, country }), [features, country]);
}

export const openHelpArticle = (id: string) =>
  router.push({ pathname: "/help/[id]", params: { id } });

export function useOpenHelpPage(): (path: string) => void {
  const openTab = useOpenTab();
  return (path) => {
    if (!isPagePath(path)) {
      return;
    }
    if (tabKeyForPath(path)) {
      openTab(path);
    } else {
      router.push(path);
    }
  };
}

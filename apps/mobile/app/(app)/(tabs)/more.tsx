import { router, useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { useWaitingImports } from "../../../src/data/imports";
import {
  parseProfileSummary,
  profileEmploymentType,
  profileFullName,
} from "../../../src/data/profile";
import { useOpenPage } from "../../../src/navigation/openPage";
import { usePhoneTabs } from "../../../src/navigation/phoneTabs";
import { useShell } from "../../../src/navigation/shell";
import { useSidebarNav } from "../../../src/navigation/sidebarMode";
import { More } from "../../../src/screens/More/More";

export default function MoreTab() {
  const shell = useShell();
  const { activeKeys, profile, features } = usePhoneTabs();
  const { waiting } = useWaitingImports({ features, online: !shell.offline });
  // With the tablet sidebar there is no More: the sidebar lists everything it does. A link to More
  // there (or More open as the window widens) goes to Home, the sidebar's first place.
  const sidebar = useSidebarNav();
  useFocusEffect(
    useCallback(() => {
      if (sidebar) {
        router.navigate("/");
      }
    }, [sidebar]),
  );
  // Settings has its own list (E12 S9); a page with a tab route opens that tab; the rest push
  // `/page/[key]`.
  const openPage = useOpenPage();
  const profileName = profileFullName(profile.data);
  if (sidebar) {
    return null;
  }
  return (
    <More
      onOpenPage={openPage}
      onOpenProfile={() => router.push("/profile")}
      onSignOut={shell.signOut}
      onSendFeedback={() => router.push("/feedback?from=more")}
      profileName={profileName}
      profilePicture={parseProfileSummary(profile.data)?.avatarUrl}
      enabledPages={profile.data?.enabledPages}
      barPageKeys={activeKeys}
      employmentType={profileEmploymentType(profile.data)}
      features={features}
      country={profile.data?.country}
      waitingImports={waiting}
    />
  );
}

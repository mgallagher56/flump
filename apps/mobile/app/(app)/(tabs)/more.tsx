import { router } from "expo-router";
import { profileEmploymentType, profileFullName } from "../../../src/data/profile";
import { useOpenPage } from "../../../src/navigation/openPage";
import { usePhoneTabs } from "../../../src/navigation/phoneTabs";
import { useShell } from "../../../src/navigation/shell";
import { More } from "../../../src/screens/More/More";

export default function MoreTab() {
  const shell = useShell();
  const { activeKeys, profile } = usePhoneTabs();
  // Settings has its own list (E12 S9); a page with a tab route opens that tab; the rest push
  // `/page/[key]`.
  const openPage = useOpenPage();
  const profileName = profileFullName(profile.data);
  return (
    <More
      onOpenPage={openPage}
      onOpenProfile={() => router.push("/profile")}
      onSignOut={shell.signOut}
      onSendFeedback={() => router.push("/feedback?from=more")}
      profileName={profileName}
      enabledPages={profile.data?.enabledPages}
      barPageKeys={activeKeys}
      employmentType={profileEmploymentType(profile.data)}
    />
  );
}

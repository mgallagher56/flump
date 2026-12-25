import { Redirect, router } from "expo-router";
import { parseProfileSummary, profileFullName } from "../../../../src/data/profile";
import { BUSINESS_MORE } from "../../../../src/navigation/pageSwitches";
import { usePhoneTabs } from "../../../../src/navigation/phoneTabs";
import { useShell } from "../../../../src/navigation/shell";
import { useSidebarNav } from "../../../../src/navigation/sidebarMode";
import { useSpaces } from "../../../../src/navigation/spaces";
import { Loading } from "../../../../src/screens/Loading/Loading";
import { More } from "../../../../src/screens/More/More";

function openPage(key: string): void {
  switch (key) {
    case "money-in":
      router.navigate("/business/money-in");
      return;
    case "dates":
      router.navigate("/business/dates");
      return;
    case "people":
      router.navigate("/business/people");
      return;
    default:
      router.push(key === "profile" ? "/profile" : "/settings");
  }
}

/**
 * The business's More: its pages that are not on the bar, and the person's own Profile and Settings, the colour theme, feedback and Sign
 * out. The tablet sidebar lists all of these, and before the business has a name there is no tab for it.
 */
export default function BusinessMoreRoute() {
  const shell = useShell();
  const { profile } = usePhoneTabs();
  const { hasBusiness, waiting } = useSpaces();
  const sidebar = useSidebarNav();
  // Opened from a link, the name may still be on its way.
  if (waiting && !sidebar) {
    return <Loading />;
  }
  if (sidebar || !hasBusiness) {
    return <Redirect href="/business" />;
  }
  return (
    <More
      groups={BUSINESS_MORE}
      onOpenPage={openPage}
      onSignOut={shell.signOut}
      onSendFeedback={() => router.push("/feedback?from=more")}
      profileName={profileFullName(profile.data)}
      hasPlusLook={profile.data?.plusLook}
      profilePicture={parseProfileSummary(profile.data)?.avatarUrl}
    />
  );
}

import { router } from "expo-router";
import type { Href } from "expo-router";
import { useProfile } from "../../../src/data/profile";
import { useShell } from "../../../src/navigation/shell";
import { More } from "../../../src/screens/More/More";

/** Settings has its own list (E12 S9); every other row opens its page. */
const pathFor = (key: string): Href =>
  key === "settings" ? "/settings" : { pathname: "/page/[key]", params: { key } };

function formatProfileName(
  firstName: string | null | undefined,
  lastName: string | null | undefined,
): string | null {
  const parts: Array<string> = [];
  if (firstName?.trim()) {
    parts.push(firstName.trim());
  }
  if (lastName?.trim()) {
    parts.push(lastName.trim());
  }
  return parts.length > 0 ? parts.join(" ") : null;
}

export default function MoreTab() {
  const shell = useShell();
  // The pages the person has switched on; restored offline nothing is read, so the defaults.
  const profile = useProfile({ enabled: !shell.offline });
  const profileName = formatProfileName(profile.data?.firstName, profile.data?.lastName);
  return (
    <More
      onOpenPage={(key) => router.push(pathFor(key))}
      onOpenProfile={() => router.push("/profile")}
      onSignOut={shell.signOut}
      profileName={profileName}
      enabledPages={profile.data?.enabledPages}
    />
  );
}

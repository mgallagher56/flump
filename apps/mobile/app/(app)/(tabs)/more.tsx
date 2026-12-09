import { router } from "expo-router";
import type { Href } from "expo-router";
import { usePhoneTabs } from "../../../src/navigation/phoneTabs";
import { useShell } from "../../../src/navigation/shell";
import { More } from "../../../src/screens/More/More";

/** Settings has its own list (E12 S9); tab-only defaults open their hidden tab; the rest push `/page/[key]`. */
const pathFor = (key: string): Href =>
  key === "settings"
    ? "/settings"
    : key === "accounts"
      ? "/accounts"
      : key === "budget"
        ? "/budget"
        : key === "takeHome"
          ? "/pay"
          : { pathname: "/page/[key]", params: { key } };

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
  const { activeKeys, profile } = usePhoneTabs();
  const profileName = formatProfileName(profile.data?.firstName, profile.data?.lastName);
  return (
    <More
      onOpenPage={(key) => {
        if (key === "accounts" || key === "budget" || key === "takeHome") {
          router.navigate(pathFor(key));
        } else {
          router.push(pathFor(key));
        }
      }}
      onOpenProfile={() => router.push("/profile")}
      onSignOut={shell.signOut}
      profileName={profileName}
      enabledPages={profile.data?.enabledPages}
      barPageKeys={activeKeys}
    />
  );
}

import { Redirect, useLocalSearchParams } from "expo-router";

/**
 * Redirects `flump://settings/profile` (and `?focus=net-worth`) to the dedicated Profile page or
 * Settings > Preferences so existing links keep working.
 */
export default function SettingsProfileRedirect() {
  const { focus } = useLocalSearchParams<{ focus?: string }>();
  if (focus === "net-worth") {
    return <Redirect href="/settings/preferences?focus=net-worth" />;
  }
  return <Redirect href="/profile" />;
}

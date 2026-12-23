import { Redirect, Stack } from "expo-router";
import { WIDGET_SETTINGS_COPY } from "../../../src/copy/homeWidgets";
import { SettingsWidgets } from "../../../src/screens/SettingsWidgets/SettingsWidgets";
import { useWidgetsAvailable } from "../../../src/widgets/useWidgetFiguresSync";

/** Settings, Home screen (F4): what the home screen widgets show, kept on this phone. */
export default function SettingsWidgetsRoute() {
  if (!useWidgetsAvailable()) {
    return <Redirect href="/settings/phone" />;
  }
  return (
    <>
      <Stack.Screen options={{ title: WIDGET_SETTINGS_COPY.title }} />
      <SettingsWidgets />
    </>
  );
}

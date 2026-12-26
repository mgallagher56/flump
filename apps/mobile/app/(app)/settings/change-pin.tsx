import { APP_LOCK } from "@flump/copy/appLock";
import { Stack } from "expo-router";
import { ChangePinPage } from "../../../src/navigation/settingsPages";

export default function ChangePinRoute() {
  return (
    <>
      <Stack.Screen options={{ title: APP_LOCK.changePin }} />
      <ChangePinPage />
    </>
  );
}

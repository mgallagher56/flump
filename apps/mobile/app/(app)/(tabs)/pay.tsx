import { router, useLocalSearchParams, useNavigation } from "expo-router";
import { useCallback, useEffect } from "react";
import { openPayRiseFromPay } from "../../../src/navigation/payRiseHandOver";
import { SALARY_WEB_ROUTE, useShell, webLink } from "../../../src/navigation/shell";
import { OfflineReading } from "../../../src/screens/OfflineReading/OfflineReading";
import { Pay } from "../../../src/screens/Pay/Pay";

/**
 * Pay (E12 S13): web's Take-home pay page for the same profile, with the pay details sheet.
 * Restored without reaching Flump, it shows the saved figures with their age and no editing (S7),
 * or says so with Try again, as Budget does. The what-if stays, as it sends nothing.
 * `?edit=1`, from Budget or Profile, opens the pay details sheet once.
 */
export default function PayTab() {
  const shell = useShell();
  const { edit } = useLocalSearchParams<{ edit?: string }>();
  const forgetEdit = useCallback(() => router.setParams({ edit: undefined }), []);
  // Restored offline the page may be the Offline screen, which cannot act on the request: drop it
  // so it never opens unexpectedly once the connection is back. Through this screen's navigation,
  // as the imperative router is not ready yet at a launch.
  const navigation = useNavigation<{ setParams: (params: { edit?: string }) => void }>();
  useEffect(() => {
    if (shell.offline && edit !== undefined) {
      navigation.setParams({ edit: undefined });
    }
  }, [shell.offline, edit, navigation]);
  return (
    <OfflineReading>
      <Pay
        onSignOut={shell.signOut}
        marketingOrigin={shell.marketingOrigin}
        openDetails={edit === "1"}
        onDetailsOpened={forgetEdit}
        links={{
          ageAndPay: webLink(shell, SALARY_WEB_ROUTE),
        }}
        onOpenPension={() => router.push({ pathname: "/page/[key]", params: { key: "pension" } })}
        onOpenPayCalculator={(page) => openPayRiseFromPay(router, page)}
      />
    </OfflineReading>
  );
}

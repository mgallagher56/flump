import {
  PAY_PENSION_WEB_ROUTE,
  SALARY_WEB_ROUTE,
  SET_UP_WEB_ROUTE,
  TAKE_HOME_WEB_ROUTE,
  useShell,
  webLink,
} from "../../../src/navigation/shell";
import { OfflineReading } from "../../../src/screens/OfflineReading";
import { Pay } from "../../../src/screens/Pay";

/**
 * Pay (E12 S13): web's Take-home pay page for the same profile, with the pay details sheet.
 * Restored without reaching Flump, it shows the saved figures with their age and no editing (S7),
 * or says so with Try again, as Budget does. The what-if stays, as it sends nothing.
 */
export default function PayTab() {
  const shell = useShell();
  return (
    <OfflineReading>
      <Pay
        onSignOut={shell.signOut}
        marketingOrigin={shell.marketingOrigin}
        links={{
          setUp: webLink(shell, SET_UP_WEB_ROUTE),
          ageAndPay: webLink(shell, SALARY_WEB_ROUTE),
          pension: webLink(shell, PAY_PENSION_WEB_ROUTE),
          takeHome: webLink(shell, TAKE_HOME_WEB_ROUTE),
        }}
      />
    </OfflineReading>
  );
}

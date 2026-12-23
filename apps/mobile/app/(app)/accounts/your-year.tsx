import { AreaGate } from "../../../src/navigation/areaGate";
import { FocusedScreen } from "../../../src/navigation/screenFocus";
import { useShell } from "../../../src/navigation/shell";
import { YourYear } from "../../../src/screens/YourYear/YourYear";

/**
 * "Your year", also opened by `flump://accounts/your-year`, as web's `/app/accounts/your-year`. The
 * one way in is a link on Net worth history; in a closed area it says it is coming soon.
 */
export default function YourYearRoute() {
  const shell = useShell();
  return (
    <AreaGate pageKey="yourYear" stacked>
      <FocusedScreen>
        <YourYear
          offline={shell.offline}
          marketingOrigin={shell.marketingOrigin}
          onSignOut={shell.signOut}
        />
      </FocusedScreen>
    </AreaGate>
  );
}

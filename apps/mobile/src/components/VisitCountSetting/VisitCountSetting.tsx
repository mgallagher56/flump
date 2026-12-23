import { LEGAL_PAGE_LINKS } from "@flump/business-details";
import { VISIT_COUNT } from "@flump/copy/settings";
import { useMemo, useState } from "react";
import { Linking, View } from "react-native";
import { useAnnounceOnIos } from "../../device/announceOnIos";
import type { VisitCountingState } from "../../device/visitCounting";
import { sitePage } from "../../navigation/sitePage";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { Switch } from "../Switch/Switch";
import { Text } from "../Text/Text";
import { createStyles } from "./VisitCountSetting.styles";

/** The cookies page's section on counting visits, as web's link. */
const COUNTING_VISITS_ANCHOR = "#counting-visits";

const cookiesPath = LEGAL_PAGE_LINKS.find((page) => page.key === "cookies")?.path ?? "/cookies";

export interface VisitCountSettingProps {
  /**
   * The choice on this phone. "unknown" while the store cannot be read: nothing is counted, the
   * switch shows off and cannot be pressed, and the line says why, so it never claims an objection.
   */
  state: VisitCountingState;
  /** Changes it at once and stores it on this phone: nothing is asked and nothing goes to Flump. */
  onChange: (off: boolean) => void;
  /** The marketing site, home of the cookies page that explains counting. */
  marketingOrigin: string;
  /** Opens the explanation; the system browser unless a test or the gallery passes its own. */
  onOpenLink?: (url: string) => void;
}

const openInBrowser = (url: string) => void Linking.openURL(url);

/**
 * The phone's way to object to counting visits (privacy notice 0.11), as web's `VisitCountSetting`
 * on Settings, Data: on by default; off is stored on this phone and stops every send from that
 * moment (`data/visitCounting.ts` reads it before each one). The line under the switch says which
 * it is, and the link opens the cookies page's section on counting visits.
 *
 * Web's setting also says when the browser's Do Not Track or Global Privacy Control turns counting
 * off. That is left out here on purpose: a phone app has no such browser signal, so the switch is
 * the phone's only way to object.
 */
export function VisitCountSetting({
  state,
  onChange,
  marketingOrigin,
  onOpenLink = openInBrowser,
}: VisitCountSettingProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [changed, setChanged] = useState(false);
  const status =
    state === "unknown" ? VISIT_COUNT.unknown : state === "off" ? VISIT_COUNT.off : VISIT_COUNT.on;
  // Read out on iOS after the person changes it; the line's live region reaches Android only.
  useAnnounceOnIos(changed ? status : null);
  return (
    <View style={styles.base} testID="visit-count-setting">
      <Switch
        quietState
        label={VISIT_COUNT.label}
        hint={VISIT_COUNT.hint}
        value={state === "on"}
        disabled={state === "unknown"}
        testID="visit-count-switch"
        onValueChange={(on) => {
          setChanged(true);
          onChange(!on);
        }}
      />
      <Text
        textStyle="body.sm"
        color="secondary"
        accessibilityLiveRegion="polite"
        testID="visit-count-status"
      >
        {status}
      </Text>
      <View style={styles.link}>
        <Button
          variant="link"
          accessibilityRole="link"
          label={VISIT_COUNT.link}
          testID="visit-count-link"
          onPress={() =>
            onOpenLink(sitePage(marketingOrigin, `${cookiesPath}${COUNTING_VISITS_ANCHOR}`))
          }
        />
      </View>
    </View>
  );
}

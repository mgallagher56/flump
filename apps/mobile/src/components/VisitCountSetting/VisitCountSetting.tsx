import { LEGAL_PAGE_LINKS } from "@flump/business-details";
import { useMemo } from "react";
import { Linking, View } from "react-native";
import { VISIT_COUNT } from "../../copy/settings";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { Switch } from "../Switch/Switch";
import { Text } from "../Text/Text";
import { createStyles } from "./VisitCountSetting.styles";

/** The cookies page's section on counting visits, as web's link. */
const COUNTING_VISITS_ANCHOR = "#counting-visits";

const cookiesPath = LEGAL_PAGE_LINKS.find((page) => page.key === "cookies")?.path ?? "/cookies";

export interface VisitCountSettingProps {
  /** True while counting is switched off on this phone. */
  off: boolean;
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
 */
export function VisitCountSetting({
  off,
  onChange,
  marketingOrigin,
  onOpenLink = openInBrowser,
}: VisitCountSettingProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={styles.base} testID="visit-count-setting">
      <Switch
        label={VISIT_COUNT.label}
        hint={VISIT_COUNT.hint}
        value={!off}
        testID="visit-count-switch"
        onValueChange={(on) => onChange(!on)}
      />
      <Text
        textStyle="body.sm"
        color="secondary"
        accessibilityLiveRegion="polite"
        testID="visit-count-status"
      >
        {off ? VISIT_COUNT.off : VISIT_COUNT.on}
      </Text>
      <View style={styles.link}>
        <Button
          variant="link"
          accessibilityRole="link"
          label={VISIT_COUNT.link}
          testID="visit-count-link"
          onPress={() => onOpenLink(`${marketingOrigin}${cookiesPath}${COUNTING_VISITS_ANCHOR}`)}
        />
      </View>
    </View>
  );
}

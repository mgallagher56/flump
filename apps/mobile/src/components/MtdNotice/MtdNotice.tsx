import { MTD_NOTICE_DETAILS_LABEL } from "@flump/copy/selfAssessment";
import type { MtdNoticeCopy, MtdNoticeLink } from "@flump/copy/selfAssessment";
import { useMemo } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { CollapsibleDrawer } from "../CollapsibleDrawer/CollapsibleDrawer";
import { Text } from "../Text/Text";
import { createStyles } from "./MtdNotice.styles";

export interface MtdNoticeProps {
  /** From `mtdNoticeCopy`. Nothing renders when it is null. */
  copy: MtdNoticeCopy | null;
  /** Opens a GOV.UK page in the phone's browser. */
  onOpenLink: (href: string) => void;
  /** Defaults to "mtd-notice". */
  testID?: string;
}

/**
 * The Making Tax Digital for Income Tax line, as web's `MtdNotice` (E28 A3): standing information
 * about a legal duty, not a prompt. One quiet paragraph, always in place, with the detail behind a
 * closed "Show details". No alert colour, nothing to dismiss and nothing stored. The words are
 * web's approved ones (`mtdNoticeCopy`), unchanged.
 */
export function MtdNotice({ copy, onOpenLink, testID = "mtd-notice" }: MtdNoticeProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  if (!copy) {
    return null;
  }
  const links = (items: ReadonlyArray<MtdNoticeLink>) => (
    <View style={styles.links}>
      {items.map((item) => (
        <Button
          key={item.href}
          label={item.label}
          variant="link"
          size="sm"
          accessibilityRole="link"
          style={styles.link}
          testID={`${testID}-link-${item.href === copy.links[0]?.href ? "check" : "sign-up"}`}
          onPress={() => onOpenLink(item.href)}
        />
      ))}
    </View>
  );
  return (
    <View style={styles.base} testID={testID}>
      <Text textStyle="body.sm" color="secondary" testID={`${testID}-lead`}>
        {copy.lead.join(" ")}
      </Text>
      {copy.details.length > 0 ? (
        <CollapsibleDrawer
          label={MTD_NOTICE_DETAILS_LABEL}
          openLabel={MTD_NOTICE_DETAILS_LABEL}
          testID={`${testID}-details`}
        >
          {copy.details.map((sentence) => (
            <Text key={sentence} textStyle="body.sm" color="secondary">
              {sentence}
            </Text>
          ))}
          {links(copy.links)}
        </CollapsibleDrawer>
      ) : (
        links(copy.links)
      )}
    </View>
  );
}

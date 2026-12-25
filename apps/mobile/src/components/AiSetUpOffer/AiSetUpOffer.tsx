import { AI_SET_UP_OFFER } from "@flump/copy/aiSetUp";
import { useMemo } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { useShowsOrbs } from "../OrbCluster/OrbCluster";
import { SetUpPaper } from "../SetUpPaper/SetUpPaper";
import { Text } from "../Text/Text";
import { TintPanel } from "../TintPanel/TintPanel";
import { createStyles, PAPER_WIDTH } from "./AiSetUpOffer.styles";

export interface AiSetUpOfferProps {
  saving: boolean;
  failed: boolean;
  onOpen: () => void;
  onNotNow: () => void;
  testID?: string;
}

export function AiSetUpOffer({
  saving,
  failed,
  onOpen,
  onNotNow,
  testID = "ai-set-up-offer",
}: AiSetUpOfferProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const showsPicture = useShowsOrbs();
  return (
    <TintPanel tint="sky" style={styles.card} testID={testID}>
      <View style={styles.top}>
        <View style={styles.words}>
          <View style={styles.chip}>
            <Text textStyle="label.sm">{AI_SET_UP_OFFER.chip}</Text>
          </View>
          <Text textStyle="heading.sm" accessibilityRole="header">
            {AI_SET_UP_OFFER.title}
          </Text>
        </View>
        {showsPicture ? <SetUpPaper paper="figures" width={PAPER_WIDTH} /> : null}
      </View>
      <Text color="secondary">{AI_SET_UP_OFFER.line}</Text>
      {failed ? <InlineAlert message={AI_SET_UP_OFFER.failed} testID={`${testID}-error`} /> : null}
      <View style={styles.actions}>
        <Button
          label={AI_SET_UP_OFFER.notNow}
          variant="outline"
          pending={saving}
          testID={`${testID}-not-now`}
          onPress={onNotNow}
        />
        <Button
          label={AI_SET_UP_OFFER.action}
          style={styles.open}
          testID={`${testID}-open`}
          onPress={onOpen}
        />
      </View>
    </TintPanel>
  );
}

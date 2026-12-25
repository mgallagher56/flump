import { PLUS_NAME } from "@flump/copy/menuWords";
import { PLUS_PAGE, plusLead } from "@flump/copy/plusBenefits";
import type { PlusBenefitsOn } from "@flump/copy/plusBenefits";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { GrainLayer } from "../GrainLayer/GrainLayer";
import { OrbCluster, useShowsOrbs } from "../OrbCluster/OrbCluster";
import { PlusExampleChart } from "../PlusExampleChart/PlusExampleChart";
import { Text } from "../Text/Text";
import { cornerOrb, createStyles } from "./PlusHero.styles";

export interface PlusHeroProps {
  on: PlusBenefitsOn;
  /** Goes to the plans and their prices. Left out for somebody who has Plus. */
  onGet?: () => void;
}

/**
 * What Flump Plus is, in the look of Home's main card, as web's `PlusHero`. It gives no price: the
 * phone's prices are the store's, which is asked for them only once the person presses "See plans".
 */
export function PlusHero({ on, onGet }: PlusHeroProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const showsOrbs = useShowsOrbs();
  const [width, setWidth] = useState(0);
  return (
    <View
      style={styles.hero}
      testID="plus-hero"
      onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
    >
      <View
        style={styles.clip}
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <GrainLayer strength="figure" />
        {width > 0 ? <OrbCluster orbs={[cornerOrb(width)]} width={width} /> : null}
      </View>
      <Text
        accessibilityRole="header"
        textStyle="pageTitle"
        color="onHero"
        style={showsOrbs ? styles.title : styles.titleAlone}
      >
        {PLUS_NAME}
      </Text>
      <Text textStyle="body.lg" color="onHero" tabular>
        {plusLead(on)}
      </Text>
      {onGet ? <Button label={PLUS_PAGE.get} testID="plus-hero-get" onPress={onGet} /> : null}
      <Text textStyle="body.sm" color="onHero">
        {PLUS_PAGE.example}
      </Text>
      {on.charts.length > 0 ? <PlusExampleChart type="ownAndOwe" /> : null}
    </View>
  );
}

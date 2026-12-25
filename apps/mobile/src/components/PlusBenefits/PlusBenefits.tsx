import { HOME_CHART_NAMES } from "@flump/copy/homeChartNames";
import { TRY_NAME } from "@flump/copy/planNames";
import { PLUS_PAGE } from "@flump/copy/plusBenefits";
import type { PlusBenefitsOn } from "@flump/copy/plusBenefits";
import { useMemo } from "react";
import type { ReactNode } from "react";
import { View } from "react-native";
import type { IconName } from "../../navigation/navItems";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { HOME_CHART_ICONS } from "../HomeChartCard/homeChartIcons";
import { PlusExampleChart } from "../PlusExampleChart/PlusExampleChart";
import { PlusPicture } from "../PlusPicture/PlusPicture";
import { SectionHeader } from "../SectionHeader/SectionHeader";
import { StatusBadge } from "../StatusBadge/StatusBadge";
import { Text } from "../Text/Text";
import { createStyles } from "./PlusBenefits.styles";

export interface PlusBenefitsProps {
  on: PlusBenefitsOn;
  /** Puts the part for people who work for themselves first. */
  worksForSelf: boolean;
  /** Goes to the plans and their prices. Left out for somebody who has Plus. */
  onGet?: () => void;
}

const TO_TRY: ReadonlyArray<{ name: string; icon: IconName }> = [
  { name: TRY_NAME.newAmount, icon: "arrow-up-down" },
  { name: TRY_NAME.pause, icon: "pause" },
  { name: TRY_NAME.setAside, icon: "piggy-bank" },
  { name: TRY_NAME.moveOneOff, icon: "calendar-days" },
  { name: TRY_NAME.extraMoney, icon: "coins" },
];

function useStyles() {
  const theme = useTheme();
  return useMemo(() => createStyles(theme), [theme]);
}

/** One thing Plus adds: what it is called, what it does, pictures of it and a way to the plans. */
function Benefit({
  id,
  icon,
  title,
  text,
  onGet,
  children,
}: {
  id: string;
  icon: IconName;
  title: string;
  text: string;
  onGet?: () => void;
  children: ReactNode;
}) {
  const styles = useStyles();
  return (
    <View style={styles.benefit} testID={id}>
      <SectionHeader title={title} tile={{ name: icon, tone: "teal" }} testID={`${id}-header`} />
      <Text tabular>{text}</Text>
      {children}
      {onGet ? (
        <Button label={PLUS_PAGE.get} variant="outline" testID={`${id}-get`} onPress={onGet} />
      ) : null}
    </View>
  );
}

/** The names of what else Plus adds. */
function Chips({
  title,
  names,
}: {
  title: string;
  names: ReadonlyArray<{ name: string; icon: IconName }>;
}) {
  const styles = useStyles();
  return (
    <View style={styles.chipsBlock}>
      <Text textStyle="label.md">{title}</Text>
      <View style={styles.chips}>
        {names.map(({ name, icon }) => (
          <StatusBadge key={name} label={name} icon={icon} />
        ))}
      </View>
    </View>
  );
}

/** What Plus adds, the parts most people can use first, as web's `PlusBenefits`. */
export function PlusBenefits({ on, worksForSelf, onGet }: PlusBenefitsProps) {
  const styles = useStyles();
  const work =
    on.invoices || on.receipts ? (
      <Benefit
        id="plus-work"
        icon="briefcase"
        title={PLUS_PAGE.work.title}
        text={PLUS_PAGE.work.words(on)}
        onGet={onGet}
      >
        {on.invoices ? <PlusPicture picture="invoices" /> : null}
        {on.receipts ? <PlusPicture picture="receipts" /> : null}
        {on.invoices && on.connectAi ? <PlusPicture picture="workToCheck" /> : null}
      </Benefit>
    ) : null;
  return (
    <View style={styles.benefits} testID="plus-benefits">
      {worksForSelf ? work : null}
      {on.charts.length > 0 ? (
        <Benefit
          id="plus-charts"
          icon="chart-pie"
          title={PLUS_PAGE.charts.title}
          text={PLUS_PAGE.charts.words(on.charts.length)}
          onGet={onGet}
        >
          <PlusExampleChart type="inAndOut" />
          <PlusExampleChart type="line" />
          <PlusExampleChart type="goalMarks" />
          <Chips
            title={PLUS_PAGE.charts.kinds}
            names={on.charts.map((type) => ({
              name: HOME_CHART_NAMES[type].name,
              icon: HOME_CHART_ICONS[type].name,
            }))}
          />
        </Benefit>
      ) : null}
      {on.plans ? (
        <Benefit
          id="plus-plans"
          icon="layers"
          title={PLUS_PAGE.plans.title}
          text={
            on.goalOrder
              ? `${PLUS_PAGE.plans.words} ${PLUS_PAGE.plans.goalOrder}`
              : PLUS_PAGE.plans.words
          }
          onGet={onGet}
        >
          <PlusPicture picture="plans" />
          <PlusPicture picture="nextYears" />
          <Chips title={PLUS_PAGE.plans.toTry} names={TO_TRY} />
        </Benefit>
      ) : null}
      {on.connectAi ? (
        <Benefit
          id="plus-connect-ai"
          icon="bot"
          title={PLUS_PAGE.connectAi.title}
          text={PLUS_PAGE.connectAi.words}
          onGet={onGet}
        >
          <PlusPicture picture="chat" />
        </Benefit>
      ) : null}
      {worksForSelf ? null : work}
    </View>
  );
}

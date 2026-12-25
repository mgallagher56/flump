import {
  addBusinessStarterLabel,
  BUSINESS_DATES as COPY,
  businessStartersLeft,
} from "@flump/copy/businessMoney";
import type { BusinessDateStarter } from "@flump/copy/businessMoney";
import { groupBusinessDates } from "@flump/finance-engine/business-money";
import { useMemo } from "react";
import { View } from "react-native";
import { Button } from "../../components/Button/Button";
import { Card } from "../../components/Card/Card";
import { CollapsibleSection } from "../../components/CollapsibleSection/CollapsibleSection";
import { EmptyState } from "../../components/EmptyState/EmptyState";
import { SectionHeader } from "../../components/SectionHeader/SectionHeader";
import { SplitRow } from "../../components/SplitRow/SplitRow";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { createStyles } from "./Business.styles";
import { DateRows } from "./DateRows";
import type { DateRowsProps } from "./DateRows";

export interface DatesPageProps extends DateRowsProps {
  onAdd: () => void;
  onStart: (starter: BusinessDateStarter) => void;
}

export function DatesPage({ dates, onAdd, onStart, ...rows }: DatesPageProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { passed, ahead, done } = groupBusinessDates(dates, rows.today);
  const starters = businessStartersLeft(dates);
  return (
    <>
      {passed.length > 0 ? (
        <View style={styles.section}>
          <SectionHeader
            title={COPY.passedTitle}
            description={COPY.passedDescription}
            tile={{ name: "calendar-check", tone: "rose" }}
            testID="business-dates-passed"
          />
          <DateRows {...rows} dates={passed} />
        </View>
      ) : null}
      <View style={styles.section}>
        <SectionHeader
          title={COPY.aheadTitle}
          tile={{ name: "calendar-days", tone: "rose" }}
          testID="business-dates-ahead"
          action={
            <Button
              label={COPY.add}
              icon="plus"
              variant="secondary"
              size="sm"
              testID="business-add-date"
              onPress={onAdd}
            />
          }
        />
        {ahead.length > 0 ? (
          <DateRows {...rows} dates={ahead} />
        ) : (
          <EmptyState
            title={COPY.noneTitle}
            description={COPY.noneDescription}
            testID="business-no-dates"
          />
        )}
      </View>
      {starters.length > 0 ? (
        <CollapsibleSection
          title={COPY.startersTitle}
          description={COPY.startersDescription}
          defaultOpen={dates.length === 0}
          testID="business-dates-common"
        >
          <Card padding="none">
            {starters.map((starter, i) => (
              <SplitRow
                key={starter.name}
                label={starter.name}
                detail={starter.about}
                divided={i > 0}
                action={{
                  label: COPY.startersAdd,
                  accessibilityLabel: addBusinessStarterLabel(starter.name),
                  onPress: () => onStart(starter),
                }}
              />
            ))}
          </Card>
        </CollapsibleSection>
      ) : null}
      {done.length > 0 ? (
        <CollapsibleSection title={COPY.doneTitle} testID="business-dates-done">
          <DateRows {...rows} dates={done} />
        </CollapsibleSection>
      ) : null}
    </>
  );
}

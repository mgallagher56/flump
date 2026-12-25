import type { BusinessMoneyInDto, BusinessPaymentDto } from "@flump/api-contract";
import { EXPORT, WEB_EXPORT } from "@flump/copy/accountData";
import { FIX_FIELDS } from "@flump/copy/accountForms";
import {
  BUSINESS_YEAR as COPY,
  businessPeriodProblems,
  businessYearFigures,
} from "@flump/copy/businessYear";
import { businessYear, lastTwelveMonths } from "@flump/finance-engine/business-money";
import type { BusinessPeriod } from "@flump/finance-engine/business-money";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { Card } from "../Card/Card";
import { DateField } from "../DateField/DateField";
import type { ExportState } from "../ExportDataSection/ExportDataSection";
import { FormField } from "../FormField/FormField";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { SplitRow } from "../SplitRow/SplitRow";
import { Text } from "../Text/Text";
import { createStyles } from "./BusinessYearForm.styles";

export interface BusinessYearFormProps {
  payments: ReadonlyArray<BusinessPaymentDto>;
  moneyIn: ReadonlyArray<BusinessMoneyInDto>;
  /** Today in London, "YYYY-MM-DD". */
  today: string;
  /** Writes an amount in the person's own currency. */
  money: (amount: number) => string;
  state: ExportState;
  asked: BusinessPeriod | null;
  offline?: boolean;
  onDownload: (period: BusinessPeriod) => void;
  onInvalid?: () => void;
  onCancel: () => void;
  testID?: string;
}

export function BusinessYearForm({
  payments,
  moneyIn,
  today,
  money,
  state,
  asked,
  offline = false,
  onDownload,
  onInvalid,
  onCancel,
  testID = "business-year-form",
}: BusinessYearFormProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const pending = state === "pending";
  const [first] = useState(() => (pending && asked) || lastTwelveMonths(today));
  const [period, setPeriod] = useState<BusinessPeriod>(first);
  const [tried, setTried] = useState(false);

  const problems = businessPeriodProblems(period);
  const ready = !problems.from && !problems.to;
  const said = asked?.from === period.from && asked.to === period.to;
  const shown = (line: string | undefined) => (tried ? line : undefined);

  const change = (next: Partial<BusinessPeriod>) => setPeriod((now) => ({ ...now, ...next }));
  const submit = () => {
    if (pending || offline) {
      return;
    }
    setTried(true);
    if (!ready) {
      onInvalid?.();
      return;
    }
    onDownload(period);
  };

  return (
    <View style={styles.base} testID={testID}>
      <Text accessibilityRole="header" textStyle="heading.md">
        {COPY.formTitle}
      </Text>
      {offline ? (
        <InlineAlert tone="info" message={COPY.offline} testID={`${testID}-offline`} />
      ) : null}
      {tried && !ready ? <InlineAlert message={FIX_FIELDS} testID={`${testID}-fix`} /> : null}
      <FormField label={COPY.from} error={shown(problems.from)}>
        <DateField
          label={COPY.from}
          value={first.from}
          editable={!pending}
          onValueChange={({ iso }) => change({ from: iso ?? "" })}
          testID={`${testID}-from`}
        />
      </FormField>
      <FormField label={COPY.to} hint={COPY.toHint} error={shown(problems.to)}>
        <DateField
          label={COPY.to}
          value={first.to}
          editable={!pending}
          onValueChange={({ iso }) => change({ to: iso ?? "" })}
          testID={`${testID}-to`}
        />
      </FormField>
      {ready ? (
        <View style={styles.actions}>
          <Text accessibilityRole="header" textStyle="heading.sm">
            {COPY.holds}
          </Text>
          <Card padding="none">
            {businessYearFigures(businessYear({ payments, moneyIn }, period)).map((figure, i) => (
              <SplitRow
                key={figure.id}
                label={figure.label}
                figure={"count" in figure ? String(figure.count) : money(figure.amount)}
                divided={i > 0}
                testID={`${testID}-${figure.id}`}
              />
            ))}
          </Card>
        </View>
      ) : null}
      <Text color="secondary">{COPY.record}</Text>
      <Text color="secondary">{COPY.sharing}</Text>
      {said ? <Outcome state={state} testID={`${testID}-outcome`} /> : null}
      <View style={styles.actions}>
        <Button
          label={pending ? COPY.pending : COPY.download}
          pending={pending}
          disabled={offline}
          testID={`${testID}-submit`}
          onPress={submit}
        />
        <Button label={COPY.close} variant="ghost" testID={`${testID}-cancel`} onPress={onCancel} />
      </View>
    </View>
  );
}

function Outcome({ state, testID }: { state: ExportState; testID: string }) {
  switch (state) {
    case "shared":
      return <InlineAlert tone="info" repeatIfCutOff message={EXPORT.shared} testID={testID} />;
    case "rateLimited":
      return <InlineAlert message={WEB_EXPORT.rateLimited} testID={testID} />;
    case "failed":
      return <InlineAlert message={WEB_EXPORT.failed} testID={testID} />;
    default:
      return null;
  }
}

import { DATA_PAGE, RESET_PHRASE, typePhraseLabel, WEB_RESET } from "@flump/copy/accountData";
import { useState } from "react";
import { ConfirmDialog } from "../../components/ConfirmDialog/ConfirmDialog";
import { PhraseConfirm } from "../../components/PhraseConfirm/PhraseConfirm";
import { Screen } from "../../components/Screen/Screen";
import { Text } from "../../components/Text/Text";
import { useUkRules } from "../../country/ukRules";
import { useResetFinancialDataFlow } from "../../features/account-data/useAccountData";

export interface ResetFinancialDataProps {
  /** Restored offline: nothing can be sent, and the page says why. */
  offline?: boolean;
  /** Every financial row is gone: setup starts again (web's `/app/onboarding`). */
  onReset: () => void;
  onOpenBusiness?: () => void;
}

/**
 * "Delete your financial data" (E12 S15, plan 9.10i): web's list of what goes and the typed phrase,
 * on a page of its own because a confirmation cannot hold a field, then web's confirmation in
 * `ConfirmDialog` before anything is sent. The sign-in and the terms agreement stay. What each
 * answer leads to is `useResetFinancialDataFlow`'s.
 */
export function ResetFinancialData({
  offline = false,
  onReset,
  onOpenBusiness,
}: ResetFinancialDataProps) {
  const flow = useResetFinancialDataFlow(onReset, onOpenBusiness);
  const ukRules = useUkRules();
  const [asking, setAsking] = useState(false);
  return (
    <Screen edges={["right", "left", "bottom"]} testID="reset-financial-data">
      <Text accessibilityRole="header" textStyle="heading.md">
        {WEB_RESET.confirmTitle}
      </Text>
      <Text>{WEB_RESET.listIntro}</Text>
      {WEB_RESET.list(ukRules).map((line) => (
        <Text key={line} color="secondary">
          {line}
        </Text>
      ))}
      <Text>{WEB_RESET.final}</Text>
      {offline ? <Text color="secondary">{DATA_PAGE.offline}</Text> : null}
      <PhraseConfirm
        phrase={RESET_PHRASE}
        label={typePhraseLabel(RESET_PHRASE)}
        confirmLabel={flow.confirmLabel}
        pendingLabel={flow.pendingLabel}
        pending={flow.pending}
        disabled={offline || flow.done}
        message={flow.message}
        action={flow.action}
        onConfirm={() => setAsking(true)}
        testID="reset-financial-data-confirm"
      />
      <ConfirmDialog
        visible={asking}
        title={WEB_RESET.confirmTitle}
        message={WEB_RESET.final}
        confirmLabel={WEB_RESET.confirm}
        tone="destructive"
        onConfirm={() => {
          setAsking(false);
          flow.confirm();
        }}
        onCancel={() => setAsking(false)}
      />
    </Screen>
  );
}

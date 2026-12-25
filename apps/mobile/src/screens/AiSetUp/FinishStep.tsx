import { hadHomeBeforeSetup, pickedAtSetup } from "@flump/api-contract";
import { AI_SET_UP, savedFiguresLine } from "@flump/copy/aiSetUp";
import { INCOME, REGION_OPTIONS, SAVE_ERRORS, SETUP_SHEET } from "@flump/copy/onboarding";
import {
  AGE_ERROR,
  isInvalidAge,
  leftOutSummary,
  NO_LEFT_OUT_VALUES,
} from "@flump/finance-engine/onboarding";
import { useMemo, useState } from "react";
import { AccessibilityInfo, useWindowDimensions, View } from "react-native";
import { Button } from "../../components/Button/Button";
import { CurrencyInput } from "../../components/CurrencyInput/CurrencyInput";
import { FormField } from "../../components/FormField/FormField";
import { IconTile } from "../../components/IconTile/IconTile";
import { InlineAlert } from "../../components/InlineAlert/InlineAlert";
import { OnboardingTotal } from "../../components/OnboardingTotal/OnboardingTotal";
import { OptionList } from "../../components/OptionList/OptionList";
import { SetupSheet, SheetRows } from "../../components/SetupSheet/SetupSheet";
import { SetupStub } from "../../components/SetupStub/SetupStub";
import { Text } from "../../components/Text/Text";
import { TintPanel } from "../../components/TintPanel/TintPanel";
import { WholeNumberInput } from "../../components/WholeNumberInput/WholeNumberInput";
import { useOnboardingWrites } from "../../data/onboarding";
import { parseOnboardingProfile } from "../../data/profile";
import { trackAppEvent } from "../../data/visitCounting";
import { useKeyboardInset } from "../../device/keyboardInset";
import { savedCounts } from "../../features/ai-set-up/setUpImports";
import type { SetUpImport } from "../../features/ai-set-up/setUpImports";
import type { UseLeftOutResult } from "../../features/ai-set-up/useLeftOut";
import { stepTotal } from "../../features/onboarding/stepTotal";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText } from "../../theme/useTextScale";
import { detailOver, PINNED_FROM } from "../Onboarding/Onboarding.styles";
import { createStyles } from "./AiSetUp.styles";
import { StepFrame } from "./StepFrame";
import type { StepPage } from "./StepFrame";

export interface FinishStepProps {
  page: StepPage;
  profile: unknown;
  imports: ReadonlyArray<SetUpImport>;
  leftOut: UseLeftOutResult;
  budgetOpen: boolean;
  busy: boolean;
  onSaving: (saving: boolean) => void;
  onFinished: () => void;
}

export function FinishStep({
  page,
  profile,
  imports,
  leftOut,
  budgetOpen,
  busy,
  onSaving,
  onFinished,
}: FinishStepProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const largeText = useLargeText();
  const window = useWindowDimensions();
  const keyboard = useKeyboardInset();
  const writes = useOnboardingWrites();
  const [atStart] = useState(() => {
    const saved = parseOnboardingProfile(profile);
    return { picked: pickedAtSetup(saved), sawHome: hadHomeBeforeSetup(saved) };
  });
  const [pressed, setPressed] = useState<"skip" | "finish" | null>(null);
  const [failed, setFailed] = useState(false);
  const { asks, typed, ukRules, change } = leftOut;
  const words = AI_SET_UP.finish;
  const badAge = isInvalidAge(typed.age);
  const asksPay = asks.includes("salary") || asks.includes("takeHome");
  const { values, summary } = leftOutSummary(typed, parseOnboardingProfile(profile), { ukRules });
  const counts = savedCounts(imports);
  const savedLine = counts ? savedFiguresLine(counts) : "";
  const cannot = page.offline || busy || pressed !== null;

  const save = async (way: "skip" | "finish") => {
    if (cannot) {
      return;
    }
    setPressed(way);
    setFailed(false);
    onSaving(true);
    leftOut.hold();
    const result = await writes.finishAfterFile({
      typed: way === "skip" ? NO_LEFT_OUT_VALUES : typed,
      budgetOpen,
      ...atStart,
    });
    onSaving(false);
    if (result.status === "saved") {
      AccessibilityInfo.announceForAccessibility(SAVE_ERRORS.saved);
      trackAppEvent({ name: "setup-done" });
      onFinished();
      return;
    }
    setPressed(null);
    setFailed(true);
  };

  const pinned = !largeText && window.height >= PINNED_FROM;
  const detail = pinned ? detailOver(window.height - keyboard) : "full";
  const problem = page.alert ?? (failed ? words.failed : null);
  const finish = (
    <Button
      label={words.finish}
      pending={pressed === "finish"}
      disabled={badAge || (cannot && pressed !== "finish")}
      style={styles.next}
      testID="ai-set-up-finish"
      onPress={() => void save("finish")}
    />
  );
  const savedPanel = (heading: string | null) =>
    savedLine ? (
      <TintPanel tint="teal" style={styles.saved} testID="ai-set-up-saved">
        <View style={styles.savedRow}>
          <IconTile name="circle-check" tone="teal" growWithText={false} />
          <View style={styles.grow}>
            {heading ? <Text textStyle="label.md">{heading}</Text> : null}
            <Text textStyle="body.sm" color="secondary" tabular>
              {savedLine}
            </Text>
          </View>
        </View>
      </TintPanel>
    ) : null;
  if (asks.length === 0) {
    return (
      <StepFrame
        page={page}
        title={words.saved}
        description={words.nothingLeft}
        notice={
          failed ? <InlineAlert message={words.failed} testID="ai-set-up-finish-error" /> : null
        }
        actions={finish}
        testID="ai-set-up-finish-step"
      >
        {savedPanel(null)}
      </StepFrame>
    );
  }
  const end = (
    <>
      {problem ? <InlineAlert message={problem} testID="ai-set-up-finish-error" /> : null}
      <View style={styles.actions}>
        <Button
          label={words.skip}
          variant="outline"
          pending={pressed === "skip"}
          disabled={cannot && pressed !== "skip"}
          testID="ai-set-up-skip"
          onPress={() => void save("skip")}
        />
        {finish}
      </View>
    </>
  );
  const foot = asksPay ? (
    <OnboardingTotal total={stepTotal("income", values, summary)} detail={detail}>
      {end}
    </OnboardingTotal>
  ) : (
    <SetupStub compact={pinned}>{end}</SetupStub>
  );
  const payLabel = ukRules ? INCOME.grossLabel : INCOME.takeHomeLabel;
  return (
    <StepFrame
      page={page}
      title={words.title}
      description={ukRules ? words.description : words.descriptionOutsideUk}
      before={savedPanel(words.saved)}
      foot={pinned ? foot : null}
      testID="ai-set-up-finish-step"
    >
      <View>
        <SetupSheet title={SETUP_SHEET.income} tile={{ name: "briefcase", tone: "rose" }}>
          {asksPay ? (
            <View style={styles.hero}>
              <FormField label={payLabel}>
                <CurrencyInput
                  look="hero"
                  suffix={ukRules ? SETUP_SHEET.aYear : SETUP_SHEET.aMonth}
                  value={ukRules ? typed.grossSalary : typed.monthlyTakeHome}
                  onValueChange={(next) =>
                    change(ukRules ? { grossSalary: next } : { monthlyTakeHome: next })
                  }
                  accessibilityLabel={payLabel}
                  testID="ai-set-up-pay"
                />
              </FormField>
            </View>
          ) : null}
          {asks.includes("region") ? (
            <View style={styles.row}>
              <OptionList
                label={INCOME.regionLabel}
                hint={INCOME.regionHint}
                variant="pills"
                options={REGION_OPTIONS}
                value={typed.taxRegion}
                onChange={(taxRegion) => change({ taxRegion })}
                testID="ai-set-up-region"
              />
            </View>
          ) : null}
          {asks.includes("age") ? (
            <SheetRows>
              <FormField label={INCOME.ageLabel} layout="row" error={badAge ? AGE_ERROR : null}>
                <WholeNumberInput
                  value={typed.age}
                  onValueChange={(age) => change({ age })}
                  accessibilityLabel={INCOME.ageLabel}
                  testID="ai-set-up-age"
                />
              </FormField>
            </SheetRows>
          ) : null}
        </SetupSheet>
        {pinned ? null : foot}
      </View>
    </StepFrame>
  );
}

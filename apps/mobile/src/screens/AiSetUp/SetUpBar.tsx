import { Button } from "../../components/Button/Button";
import { OnboardingStepper } from "../../components/OnboardingStepper/OnboardingStepper";

export interface SetUpBarProps {
  labels?: ReadonlyArray<string>;
  current?: number;
  onBack?: () => void;
  leaveLabel: string;
  leaving: boolean;
  disabled: boolean;
  busy?: boolean;
  onExit: () => void;
}

export function SetUpBar({
  labels = [],
  current = 1,
  onBack,
  leaveLabel,
  leaving,
  disabled,
  busy = false,
  onExit,
}: SetUpBarProps) {
  return (
    <OnboardingStepper
      labels={labels}
      current={current}
      onBack={onBack}
      busy={leaving || busy}
      testID="ai-set-up-stepper"
    >
      <Button
        label={leaveLabel}
        variant="link"
        size="sm"
        pending={leaving}
        disabled={disabled || busy}
        testID="ai-set-up-exit"
        onPress={onExit}
      />
    </OnboardingStepper>
  );
}

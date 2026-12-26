import { APP_PIN } from "@flump/copy/appLock";
import { useScreenReaderOn } from "../../device/useScreenReaderOn";
import { FormField } from "../FormField/FormField";
import { PinField } from "../PinField/PinField";
import { useNewPin } from "./useNewPin";

export interface NewPinProps {
  onChosen: (pin: string) => Promise<boolean>;
}

export function NewPin({ onChosen }: NewPinProps) {
  const isHeadingReadFirst = useScreenReaderOn();
  const { label, error, clearError, complete } = useNewPin(onChosen);
  return (
    <FormField label={label} error={error}>
      <PinField
        accessibilityLabel={APP_PIN.spoken(label)}
        onStart={clearError}
        onComplete={complete}
        focus={!isHeadingReadFirst}
        testID="new-pin"
      />
    </FormField>
  );
}

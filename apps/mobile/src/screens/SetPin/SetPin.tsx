import { APP_PIN } from "@flump/copy/appLock";
import { Button } from "../../components/Button/Button";
import { NewPin } from "../../components/NewPin/NewPin";
import type { TextRef } from "../../components/Text/Text";
import { SIGN_OUT } from "../../copy/auth";
import { useFocusOnArrival } from "../../navigation/useFocusOnArrival";
import { StatusMessage } from "../StatusMessage/StatusMessage";

export interface SetPinProps {
  onChosen: (pin: string) => Promise<boolean>;
  onSignOut: () => void;
}

export function SetPin({ onChosen, onSignOut }: SetPinProps) {
  const heading = useFocusOnArrival<TextRef>();
  return (
    <StatusMessage
      heading={APP_PIN.heading}
      headingRef={heading}
      body={APP_PIN.body}
      testID="set-pin"
    >
      <NewPin onChosen={onChosen} />
      <Button label={SIGN_OUT} variant="ghost" testID="set-pin-sign-out" onPress={onSignOut} />
    </StatusMessage>
  );
}

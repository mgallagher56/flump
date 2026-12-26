import { FlumpLogo } from "../../components/FlumpLogo/FlumpLogo";
import { Screen } from "../../components/Screen/Screen";

export function LockCover() {
  return (
    <Screen centred scroll={false} testID="lock-cover">
      <FlumpLogo size="md" />
    </Screen>
  );
}

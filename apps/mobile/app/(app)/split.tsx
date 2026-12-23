import { FocusedScreen } from "../../src/navigation/screenFocus";
import { SharedGroupMemberPage } from "../../src/navigation/sharedGroupPages";

/**
 * A Group expenses group opened by its share link (`src/navigation/nativeIntent.ts`), as web's
 * `/split`. This is the signed-in page. With nobody signed in, the layout above gives `SessionGate`
 * the same group to look at, in place of the sign-in screen.
 */
export default function SharedGroupRoute() {
  return (
    <FocusedScreen>
      <SharedGroupMemberPage />
    </FocusedScreen>
  );
}

import { SPLIT_PHONE } from "@flump/copy/splitCosts";
import { Button } from "../../components/Button/Button";
import { SESSION_ENDED_HEADING, SIGN_IN, sessionEndedBody } from "../../copy/auth";
import { StatusMessage } from "../StatusMessage/StatusMessage";

/** WorkOS refused the refresh token or the API refused a fresh one; the phone is already cleared. */
export function SessionEnded({
  onSignIn,
  onOpenSharedGroup,
}: {
  onSignIn: () => void;
  /** Back to the Group expenses group last opened by its link, while the phone holds one. */
  onOpenSharedGroup?: () => void;
}) {
  return (
    <StatusMessage heading={SESSION_ENDED_HEADING} body={sessionEndedBody()}>
      <Button label={SIGN_IN} size="lg" onPress={onSignIn} />
      {onOpenSharedGroup ? (
        <Button label={SPLIT_PHONE.openShared} variant="ghost" onPress={onOpenSharedGroup} />
      ) : null}
    </StatusMessage>
  );
}

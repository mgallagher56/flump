import { Button } from "../../components/Button/Button";
import { NOT_INVITED_BODY, NOT_INVITED_HEADING, SIGN_OUT } from "../../copy/auth";
import { AccountDataActions } from "../AccountDataActions/AccountDataActions";
import { StatusMessage } from "../StatusMessage/StatusMessage";

export interface NotInvitedProps {
  onSignOut: () => void;
  /**
   * Opens "Delete your account" (E12 S9). With it, "Download your data" shows too, as on web's
   * not-invited page: a removed member keeps their data until they delete it.
   */
  onDeleteAccount?: () => void;
}

/**
 * Signed in, but not on the beta list: a way out, not an error (S2b acceptance 7). Sign out is the
 * card's way on; the data rights sit under the card as quiet rows (A6).
 */
export function NotInvited({ onSignOut, onDeleteAccount }: NotInvitedProps) {
  return (
    <StatusMessage
      heading={NOT_INVITED_HEADING}
      body={NOT_INVITED_BODY}
      after={
        onDeleteAccount ? (
          <AccountDataActions layout="quiet" onOpenDelete={onDeleteAccount} />
        ) : undefined
      }
    >
      <Button label={SIGN_OUT} variant="secondary" onPress={onSignOut} />
    </StatusMessage>
  );
}

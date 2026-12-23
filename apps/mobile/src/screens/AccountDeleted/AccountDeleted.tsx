import { ACCOUNT_DELETED_CLOSE, WEB_ACCOUNT_DELETED } from "@flump/copy/accountData";
import { Button } from "../../components/Button/Button";
import { Text } from "../../components/Text/Text";
import { StatusMessage } from "../StatusMessage/StatusMessage";

export interface AccountDeletedProps {
  /** On to the sign-in screen. */
  onClose: () => void;
}

/**
 * After a deletion (E12 S9): the device is already wiped, as at sign-out, and this replaces the
 * signed-in shell in web's `AccountDeletedNotice` words, without web's link to the home page, whose
 * menus lead to prices (store rules).
 */
export function AccountDeleted({ onClose }: AccountDeletedProps) {
  return (
    <StatusMessage heading={WEB_ACCOUNT_DELETED.heading} body={WEB_ACCOUNT_DELETED.body}>
      <Text color="secondary">{WEB_ACCOUNT_DELETED.thanks}</Text>
      <Button
        label={ACCOUNT_DELETED_CLOSE}
        variant="ghost"
        testID="account-deleted-close"
        onPress={onClose}
      />
    </StatusMessage>
  );
}

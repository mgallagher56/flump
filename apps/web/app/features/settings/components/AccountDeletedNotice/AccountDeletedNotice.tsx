import { WEB_ACCOUNT_DELETED } from "@flump/copy/accountData";
import { Button, ButtonLink, Card, PageBody } from "@repo/ui";
import { useEffect } from "react";
import type { FC } from "react";
import { FinishDeletionPanel } from "~/features/settings/components/FinishDeletionPanel/FinishDeletionPanel";
import { useDeleteAccount } from "~/features/settings/hooks/useDeleteAccount";
import { clearUserStorage } from "~/utils/userStorage";
import { noticeCard, noticeCopy, noticeHeading, noticeWrap } from "./AccountDeletedNotice.styles";

export interface AccountDeletedNoticeProps {
  /** Where the home link goes: the public marketing site. */
  homeUrl: string;
  /**
   * The data is erased but removing the login did not finish (the backend answered 410): show the
   * last step instead of the confirmation.
   */
  pending?: boolean;
}

/** Wires the last-step panel to the settings route's delete action. */
const FinishDeletion: FC = () => {
  const { status, submit } = useDeleteAccount();
  return <FinishDeletionPanel status={status} onConfirm={submit} />;
};

/**
 * Signed-out confirmation after an account deletion, or (with `pending`) the last step of a
 * deletion that stopped before the login was removed. Clears this browser's per-user storage on
 * mount, as signing out does, so nothing about the deleted account stays on the device.
 */
export const AccountDeletedNotice: FC<AccountDeletedNoticeProps> = ({
  homeUrl,
  pending = false,
}) => {
  useEffect(() => clearUserStorage(), []);

  if (pending) {
    return (
      <PageBody>
        <div
          className={noticeWrap()}
          id="account-deleted-notice"
          data-testid="account-deleted-notice"
        >
          <FinishDeletion />
          {/* The focused shell has no account menu, so the way out is here (root.tsx clears this
              browser's storage for any form posting to /logout). */}
          <form action="/logout" method="post">
            <Button type="submit" variant="ghost">
              Sign out
            </Button>
          </form>
        </div>
      </PageBody>
    );
  }

  return (
    // PageBody's gutters, the same as the not-found card (P76).
    <PageBody>
      <div
        className={noticeWrap()}
        id="account-deleted-notice"
        data-testid="account-deleted-notice"
      >
        <Card
          grain="standard"
          as="section"
          aria-labelledby="account-deleted-heading"
          className={noticeCard()}
        >
          <h1 className={noticeHeading()} id="account-deleted-heading">
            {WEB_ACCOUNT_DELETED.heading}
          </h1>
          <p className={noticeCopy()}>{WEB_ACCOUNT_DELETED.body}</p>
          <p className={noticeCopy()}>{WEB_ACCOUNT_DELETED.thanks}</p>
          <div>
            <ButtonLink href={homeUrl} variant="outline">
              {WEB_ACCOUNT_DELETED.homeLink}
            </ButtonLink>
          </div>
        </Card>
      </div>
    </PageBody>
  );
};

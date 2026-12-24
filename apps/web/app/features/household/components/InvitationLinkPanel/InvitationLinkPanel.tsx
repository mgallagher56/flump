import { HOUSEHOLD_JOIN } from "@flump/copy/household";
import { Link2 } from "@flump/icons/web";
import { Card, PageSection } from "@repo/ui";
import type { FC } from "react";
import { InvitationLink } from "~/features/invites/components/InvitationLink/InvitationLink";
import type { InvitationLinkProps } from "~/features/invites/components/InvitationLink/InvitationLink";
import { HOUSEHOLD_SETTINGS_PATH } from "~/features/settings/account";
import { SignInAgainButton } from "~/features/settings/components/SignInAgainButton/SignInAgainButton";

const INTRO = [
  "The other person will see your name. They see none of your figures until you choose what to share, and you see none of theirs until they do.",
  HOUSEHOLD_JOIN.leaveAnyTime,
];

export interface InvitationLinkPanelProps extends InvitationLinkProps {
  /** The link was refused because the last sign-in is too old: offers "Sign in again". */
  signInAgain?: boolean;
}

/** The household's invitation link (E34 C3): Flump makes a link and sends nothing. */
export const InvitationLinkPanel: FC<InvitationLinkPanelProps> = ({
  signInAgain = false,
  ...props
}) => (
  <PageSection
    description="Make a link and give it to the other person yourself. Flump sends nothing."
    icon={Link2}
    id="household-invitation"
    title="Invite someone to your household"
    tone="neutral"
  >
    <Card grain="standard">
      <InvitationLink {...props} intro={INTRO} />
      {signInAgain ? <SignInAgainButton returnPath={HOUSEHOLD_SETTINGS_PATH} /> : null}
    </Card>
  </PageSection>
);

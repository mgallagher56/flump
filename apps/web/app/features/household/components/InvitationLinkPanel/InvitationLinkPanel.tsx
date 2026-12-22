import { HOUSEHOLD_JOIN } from "@flump/copy/household";
import { Link2 } from "@flump/icons/web";
import { Card, PageSection } from "@repo/ui";
import type { FC } from "react";
import { InvitationLink } from "~/features/invites/components/InvitationLink/InvitationLink";
import type { InvitationLinkProps } from "~/features/invites/components/InvitationLink/InvitationLink";

const INTRO = [
  "The other person will see your name. They see none of your figures until you choose what to share, and you see none of theirs until they do.",
  HOUSEHOLD_JOIN.leaveAnyTime,
];

/** The household's invitation link (E34 C3): Flump makes a link and sends nothing. */
export const InvitationLinkPanel: FC<InvitationLinkProps> = (props) => (
  <PageSection
    description="Make a link and give it to the other person yourself. Flump sends nothing."
    icon={Link2}
    id="household-invitation"
    title="Invite someone to your household"
    tone="neutral"
  >
    <Card grain="standard">
      <InvitationLink {...props} intro={INTRO} />
    </Card>
  </PageSection>
);

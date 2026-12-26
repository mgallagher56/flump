import { SETTINGS } from "@flump/copy/settings";
import { PageBody, PageHeader } from "@repo/ui";
import type { FC } from "react";
import { ProfileSections } from "~/features/settings/components/ProfileSections/ProfileSections";
import { useUserProfile } from "~/hooks/useUserProfile";
import type { UserProfile } from "~/hooks/useUserProfile";
import { profilePageRoot } from "./ProfilePage.styles";

export interface ProfilePageProps {
  /** The profile from the route loader. */
  initialProfile: UserProfile;
  /** The email the person signs in with; null when it could not be read. */
  email?: string | null;
  /** The signed-in auth user, used for name and avatar fallbacks. */
  user?: { firstName?: string; lastName?: string; user_metadata?: Record<string, string> } | null;
}

/**
 * Profile (`/app/profile`): facts about you that Flump's figures use. Your details, your age and
 * pay, how we work out your tax, and Security, in the standard page width with no hero. How
 * the app behaves is in Settings, the other tab under the top bar. Every change saves straight away.
 */
export const ProfilePage: FC<ProfilePageProps> = ({ initialProfile, email, user }) => {
  const { profile } = useUserProfile();
  const effectiveProfile = profile.id ? profile : initialProfile;

  return (
    <PageBody className={profilePageRoot()} id="profile-page" data-testid="profile-page">
      <PageHeader
        title={SETTINGS.profile}
        description="Your details and the facts Flump uses to work out your figures. Each change saves as you make it."
      />
      {/* Keyed on the profile id, so the form seeds again once the saved profile arrives. */}
      <ProfileSections
        email={email}
        key={effectiveProfile.id}
        profile={effectiveProfile}
        user={user}
      />
    </PageBody>
  );
};

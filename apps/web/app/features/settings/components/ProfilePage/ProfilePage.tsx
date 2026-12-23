import { SETTINGS } from "@flump/copy/settings";
import { ButtonLink, PageBody, PageHeader } from "@repo/ui";
import type { FC, MouseEvent } from "react";
import { SETTINGS_ROUTE } from "~/components/navigation/navConfig";
import { ProfileSections } from "~/features/settings/components/ProfileSections/ProfileSections";
import { useNavigateOrLoad } from "~/hooks/useNavigateOrLoad";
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
 * pay, how we work out your tax, in the standard page width with no hero. How
 * the app behaves is in Settings, linked beside the heading. Every change saves straight away.
 */
export const ProfilePage: FC<ProfilePageProps> = ({ initialProfile, email, user }) => {
  const { profile } = useUserProfile();
  const effectiveProfile = profile.id ? profile : initialProfile;

  const navigate = useNavigateOrLoad();

  return (
    <PageBody className={profilePageRoot()} id="profile-page" data-testid="profile-page">
      <PageHeader
        title={SETTINGS.profile}
        description="Your details and the facts Flump uses to work out your figures. Each change saves as you make it."
        actions={
          <ButtonLink
            data-testid="profile-settings-link"
            href={SETTINGS_ROUTE}
            id="profile-settings-link"
            size="sm"
            variant="link"
            onClick={(e: MouseEvent<HTMLAnchorElement>) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) {
                return;
              }
              e.preventDefault();
              navigate(SETTINGS_ROUTE);
            }}
          >
            {SETTINGS.title}
          </ButtonLink>
        }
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

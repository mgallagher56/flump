import type {
  AdvertReportResponse,
  CheckInRemindersResponse,
  EntitlementsResponse,
  NewsEmailsResponse,
} from "@flump/api-contract";
import type { NetWorthChoicesAvailable } from "@flump/finance-engine";
import { PageBody, PageHeader, PageSectionsBeside, Tabs } from "@repo/ui";
import { useEffect, useState } from "react";
import type { FC } from "react";
import { useLocation } from "react-router";
import { HouseholdTab } from "~/features/household/components/HouseholdTab/HouseholdTab";
import type { HouseholdSettingsData } from "~/features/household/household";
import type { PlusSharingState } from "~/features/plus/plusSharing";
import { ConnectAiTab } from "~/features/settings/components/ConnectAiTab/ConnectAiTab";
import { DataTab } from "~/features/settings/components/DataTab/DataTab";
import { GeneralTab } from "~/features/settings/components/GeneralTab/GeneralTab";
import { PlanTab } from "~/features/settings/components/PlanTab/PlanTab";
import { SecurityTab } from "~/features/settings/components/SecurityTab/SecurityTab";
import { WhatYouUseTab } from "~/features/settings/components/WhatYouUseTab/WhatYouUseTab";
import { parseSettingsTab, settingsTabItems } from "~/features/settings/settings-tabs";
import type { SettingsTab } from "~/features/settings/settings-tabs";
import type { ViewAccessState } from "~/features/view-access/viewAccess";
import { useRolloutFeatures } from "~/hooks/useRolloutFeatures";
import { useUserProfile } from "~/hooks/useUserProfile";
import type { UserProfile } from "~/hooks/useUserProfile";
import { trackAppEvent } from "~/services/analytics";
import { optionValue } from "~/utils/optionValue";
import { headerAndTabs } from "./SettingsPage.styles";

export interface SettingsPageProps {
  /** The profile from the route loader. */
  initialProfile: UserProfile;
  /** The sign-in email resolved server-side from GET /user-profile/email. */
  accountEmail?: string | null;
  /** The public Connect AI page (marketing `/features/ai-connection#setup`), for the Connect AI tab's steps. */
  aiGuideUrl?: string;
  /** The address an AI assistant connects to (the backend's `/mcp`). */
  mcpServerUrl?: string;
  /** Which net worth choices apply to the user's accounts; null when they could not be read. */
  netWorthChoices?: NetWorthChoicesAvailable | null;
  /** The reminder email switch's state; null when unread (no switch shows). */
  checkInReminders?: CheckInRemindersResponse | null;
  /** News and offers by email; null when unread (no switch shows). */
  newsEmails?: NewsEmailsResponse | null;
  /** True for a beta admin: the Security tab links to the feedback and rollout pages. */
  isBetaAdmin?: boolean;
  /**
   * The household state from the loader (E34 C3). Null or absent when GET /household did not
   * succeed: then there is no Household tab and `?tab=household` is an unknown tab.
   */
  household?: HouseholdSettingsData | null;
  /**
   * The tab to open first, chosen by the loader from `?tab=` so the first HTML already shows it
   * (the household join flow lands on `?tab=household`). General when absent.
   */
  initialTab?: SettingsTab;
  /**
   * The Flump Plus entitlement for the Plan tab: null when it could not be read, absent while the
   * `plus` area is off (no tab then).
   */
  plan?: EntitlementsResponse | null;
  /** The person's side of a plan for two: null when it could not be read, absent with `plus` off. */
  plusSharing?: PlusSharingState;
  /**
   * Whether the admin's own manual Plus grant exists (GET /beta/admin/plus): null or absent when
   * not read (not an admin, `plus` off, or the read failed), and then there is no switch.
   */
  adminPlusEnabled?: boolean | null;
  /** Who can look at the person's finances (view-only access); null when it could not be read. */
  viewAccess?: ViewAccessState;
  /** The advert that brought the person here; null when none is saved. */
  signUpAdvert?: string | null;
  /** An admin's counts for each advert: null when they could not be read, absent for anyone else. */
  advertReport?: AdvertReportResponse["adverts"] | null;
  /** The signed-in auth user. */
  user?: {
    email?: string;
    firstName?: string;
    lastName?: string;
    user_metadata?: Record<string, string>;
  } | null;
}

/**
 * Settings (E15 T3.10, E16 PR 9, R2-9): how the app behaves for you, in General, What you use,
 * Security, Plan (while the `plus` area is on), Connect AI, Data and (when available) Household tabs, in the standard page width with no hero. Facts
 * about you are on the Profile page, the other tab under the top bar. The email shows once, on the
 * Security tab. Every change saves straight away, so there is nothing unsaved to guard when
 * switching tabs.
 */
export const SettingsPage: FC<SettingsPageProps> = ({
  initialProfile,
  accountEmail,
  user,
  aiGuideUrl,
  mcpServerUrl,
  netWorthChoices,
  checkInReminders = null,
  newsEmails = null,
  isBetaAdmin = false,
  household = null,
  initialTab = "general",
  plan,
  plusSharing,
  adminPlusEnabled = null,
  viewAccess,
  signUpAdvert = null,
  advertReport,
}) => {
  const optionalTabs = {
    householdAvailable: household !== null,
    planAvailable: plan !== undefined,
  };
  const { profile, updateProfile } = useUserProfile();
  const features = useRolloutFeatures();
  const effectiveProfile = profile.id ? profile : initialProfile;
  const email = accountEmail || user?.email || effectiveProfile.email;

  let search: string;
  try {
    // oxlint-disable-next-line react-hooks/rules-of-hooks -- fallback when rendered outside Router in unit tests
    search = useLocation().search;
  } catch {
    search = typeof window !== "undefined" ? window.location.search : "";
  }
  // No or an unknown `?tab=` (the drawer's plain Settings link) falls back to the loader's
  // choice, which is General then, so the tab on screen matches the row the drawer marks. The
  // loader reads the same `?tab=`, so the server and client markup match.
  const urlTab = parseSettingsTab(search, optionalTabs) ?? initialTab;
  const [activeTab, setActiveTab] = useState<SettingsTab>(urlTab);
  // A later change of `?tab=` on the client (a link to ?tab=connect-ai) switches
  // tab. It is adjusted during render, not in an effect, so there is no extra render pass.
  const urlKey = `${search}|${String(optionalTabs.householdAvailable)}|${String(optionalTabs.planAvailable)}|${initialTab}`;
  const [shownFor, setShownFor] = useState(urlKey);
  if (shownFor !== urlKey) {
    setShownFor(urlKey);
    setActiveTab(urlTab);
  }

  // Counting visits: each time the Connect AI tab is opened.
  useEffect(() => {
    if (activeTab === "connect-ai") {
      trackAppEvent({ name: "connect-ai-open" });
    }
  }, [activeTab]);

  return (
    <PageBody id="settings-page" data-testid="settings-page">
      <div className={headerAndTabs()}>
        <PageHeader
          title="Settings"
          description="How Flump works for you, how you sign in, Connect AI and your data."
        />

        <PageSectionsBeside>
          <Tabs
            activationMode="manual"
            aria-label="Settings sections"
            items={[...settingsTabItems(optionalTabs)]}
            value={activeTab}
            onValueChange={(value) => {
              const tab = optionValue(settingsTabItems(optionalTabs), value);
              if (tab) {
                setActiveTab(tab);
              }
            }}
          >
            <Tabs.Panel value="general">
              <GeneralTab
                key={effectiveProfile.id}
                netWorthChoices={netWorthChoices}
                checkInReminders={checkInReminders}
                newsEmails={newsEmails}
                plusShown={plan !== undefined}
                profile={effectiveProfile}
              />
            </Tabs.Panel>
            <Tabs.Panel value="what-you-use">
              <WhatYouUseTab
                features={features}
                key={effectiveProfile.id}
                profile={effectiveProfile}
                onSave={(update) => updateProfile(update)}
              />
            </Tabs.Panel>
            <Tabs.Panel value="security">
              <SecurityTab
                email={email}
                isBetaAdmin={isBetaAdmin}
                {...(advertReport !== undefined && { advertReport })}
              />
            </Tabs.Panel>
            {plan === undefined ? null : (
              <Tabs.Panel value="plan">
                <PlanTab
                  adminPlusEnabled={isBetaAdmin ? adminPlusEnabled : null}
                  plan={plan}
                  plusSharing={plusSharing}
                />
              </Tabs.Panel>
            )}
            <Tabs.Panel value="connect-ai">
              <ConnectAiTab guideUrl={aiGuideUrl} serverUrl={mcpServerUrl} />
            </Tabs.Panel>
            <Tabs.Panel value="data">
              <DataTab
                signUpAdvert={signUpAdvert}
                {...(viewAccess !== undefined && { viewAccess })}
              />
            </Tabs.Panel>
            {household ? (
              <Tabs.Panel value="household">
                <HouseholdTab data={household} />
              </Tabs.Panel>
            ) : null}
          </Tabs>
        </PageSectionsBeside>
      </div>
    </PageBody>
  );
};

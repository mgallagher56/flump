import { getUkCalendarDate } from "@flump/finance-engine";
import { PageBody, PageHeader } from "@repo/ui";
import { useMemo, useState } from "react";
import type { FC } from "react";
import { useLoaderData, useNavigate } from "react-router";
import { PageHelp } from "~/features/intro/components/PageHelp/PageHelp";
import { HoursLog } from "~/features/take-home/components/HoursLog/HoursLog";
import { TakeHomeCalculator } from "~/features/take-home/components/TakeHomeCalculator/TakeHomeCalculator";
import { usePayHours } from "~/features/take-home/usePayHours";
import { normalizeProfile, useUserProfile } from "~/hooks/useUserProfile";
import type { loader } from "~/routes/app.take-home";
import { salaryProfileFirst } from "~/utils/profileFirst";
import { pageRoot } from "./TakeHomeContainer.styles";

/** Take-home pay from saved figures, and what a change in pay would do to it. */
const TakeHomeContainer: FC = () => {
  const loaderData = useLoaderData<typeof loader>();
  const navigate = useNavigate();
  const { profile: rootProfile } = useUserProfile();
  const userProfile = loaderData?.userProfile;
  // Loader data only (audit slice 8): this page's saved profile, else the root loader's.
  const profile = useMemo(
    () => (userProfile ? normalizeProfile(userProfile) : rootProfile),
    [userProfile, rootProfile],
  );
  const effectiveSalary = salaryProfileFirst(profile);

  return (
    <PageBody className={pageRoot()} data-testid="take-home-page" id="take-home-page">
      <PageHeader
        titleAside={<PageHelp page="pay" />}
        description="What you take home each month, and what a change in pay would do to it."
        title="Take-home pay"
      />
      <TakeHomeCalculator
        initialSalary={effectiveSalary}
        // The saved row from the first render.
        profile={profile}
        onTryInSavings={(monthlyChange) =>
          // Router state, not the URL: no money values in links or history entries.
          void navigate("/app/savings#forecast", {
            state: { payChange: Math.round(monthlyChange) },
          })
        }
      />
      {profile?.payBasis === "hourly" ? (
        <HoursLogSection usualHoursAWeek={profile.usualHoursAWeek ?? null} />
      ) : null}
    </PageBody>
  );
};

/** The hours log, for people paid by the hour: it loads only for them. */
const HoursLogSection: FC<{ usualHoursAWeek: number | null }> = ({ usualHoursAWeek }) => {
  const { list, loadError, add, remove } = usePayHours();
  // Today in London, read once: the newest month the log offers.
  const [today] = useState(() => getUkCalendarDate(new Date()));
  return (
    <HoursLog
      list={list}
      loadError={loadError}
      today={today}
      usualHoursAWeek={usualHoursAWeek}
      onAdd={add}
      onRemove={remove}
    />
  );
};

export default TakeHomeContainer;

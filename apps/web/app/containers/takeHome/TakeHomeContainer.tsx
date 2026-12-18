import { PageBody, PageHeader } from "@repo/ui";
import { useMemo } from "react";
import type { FC } from "react";
import { useLoaderData, useNavigate } from "react-router";
import { PageHelp } from "~/features/intro/components/PageHelp/PageHelp";
import { TakeHomeCalculator } from "~/features/take-home/components/TakeHomeCalculator/TakeHomeCalculator";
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
        onApplyIncrease={(monthlyIncrease) =>
          // Router state, not the URL: no money values in links or history entries.
          void navigate("/app/savings#forecast", {
            state: { payRise: Math.round(monthlyIncrease) },
          })
        }
      />
    </PageBody>
  );
};

export default TakeHomeContainer;

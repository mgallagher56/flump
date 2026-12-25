import { usesUkRules } from "@flump/api-contract";
import { PAY } from "@flump/copy/pay";
import {
  childBenefitIncomeLeavesOutPension,
  childBenefitStartingIncome,
  getUkCalendarDate,
  getUkTaxYearContext,
  heldPay,
  savedChildBenefitChildren,
  selectPayPage,
} from "@flump/finance-engine";
import { PageBody, PageHeader } from "@repo/ui";
import { useCallback, useMemo, useState } from "react";
import type { FC } from "react";
import { useLoaderData, useRevalidator } from "react-router";
import { PageHelp } from "~/features/intro/components/PageHelp/PageHelp";
import { ChildBenefit } from "~/features/take-home/components/ChildBenefit/ChildBenefit";
import type { ChildBenefitProps } from "~/features/take-home/components/ChildBenefit/ChildBenefit";
import { HoursLog } from "~/features/take-home/components/HoursLog/HoursLog";
import { PayOverTime } from "~/features/take-home/components/PayOverTime/PayOverTime";
import { TakeHomeCalculator } from "~/features/take-home/components/TakeHomeCalculator/TakeHomeCalculator";
import { useHouseholdHigherIncome } from "~/features/take-home/useHouseholdHigherIncome";
import { usePayHours } from "~/features/take-home/usePayHours";
import { normalizeProfile, useUserProfile } from "~/hooks/useUserProfile";
import type { UserProfile } from "~/hooks/useUserProfile";
import type { loader } from "~/routes/app.take-home";
import { salaryProfileFirst } from "~/utils/profileFirst";
import { pageRoot } from "./TakeHomeContainer.styles";

/** Take-home pay from saved figures, and what a change in pay would do to it. */
const TakeHomeContainer: FC = () => {
  const loaderData = useLoaderData<typeof loader>();
  const { profile: rootProfile, updateProfile } = useUserProfile();
  const userProfile = loaderData?.userProfile;
  // Loader data only (audit slice 8): this page's saved profile, else the root loader's.
  const profile = useMemo(
    () => (userProfile ? normalizeProfile(userProfile) : rootProfile),
    [userProfile, rootProfile],
  );
  const effectiveSalary = salaryProfileFirst(profile);
  const ukRules = usesUkRules(profile?.country);
  const held = useMemo(() => (profile ? heldPay(profile, ukRules) : null), [profile, ukRules]);
  const [thisMonth] = useState(() => getUkCalendarDate(new Date()).slice(0, 7));
  const { revalidate } = useRevalidator();

  return (
    <PageBody className={pageRoot()} data-testid="take-home-page" id="take-home-page">
      <PageHeader
        titleAside={<PageHelp page="pay" />}
        description={ukRules ? PAY.description : PAY.descriptionOutsideUk}
        title={PAY.title}
      />
      <TakeHomeCalculator
        initialSalary={effectiveSalary}
        // The saved row from the first render.
        profile={profile}
      >
        <PayOverTime
          entries={loaderData?.payHistory ?? null}
          held={held}
          thisMonth={thisMonth}
          ukRules={ukRules}
          onChanged={revalidate}
        />
      </TakeHomeCalculator>
      {ukRules && profile?.payBasis === "hourly" ? (
        <HoursLogSection usualHoursAWeek={profile.usualHoursAWeek ?? null} />
      ) : null}
      {ukRules && profile ? (
        <ChildBenefitSection
          profile={profile}
          salary={effectiveSalary}
          onSave={(childBenefitChildren) => updateProfile({ childBenefitChildren })}
        />
      ) : null}
    </PageBody>
  );
};

/** Child Benefit and its charge, from the saved number of children and the saved pay (UK). */
const ChildBenefitSection: FC<
  Pick<ChildBenefitProps, "onSave"> & {
    profile: UserProfile;
    salary: number | null;
  }
> = ({ profile, salary, onSave }) => {
  // Whose income is higher in the household is asked only once the section is opened.
  const [opened, setOpened] = useState(false);
  const onOpened = useCallback(() => setOpened(true), []);
  const householdHigherIncome = useHouseholdHigherIncome(opened);
  const taxYear = getUkTaxYearContext().ratesYear;
  // The page above, for its saved facts and for whether it ends with the page's one notice: only
  // worked-out pay does.
  const page = useMemo(
    () => selectPayPage({ profile, annualSalary: salary, taxYear }),
    [profile, salary, taxYear],
  );
  const startingIncome = useMemo(
    () => childBenefitStartingIncome(page.facts, taxYear),
    [page, taxYear],
  );
  return (
    <ChildBenefit
      householdHigherIncome={householdHigherIncome}
      onOpened={onOpened}
      savedChildren={savedChildBenefitChildren(profile.childBenefitChildren)}
      showNotice={page.state.kind !== "workedOut"}
      startingIncome={startingIncome}
      startsBeforePension={childBenefitIncomeLeavesOutPension(page.facts)}
      taxYear={taxYear}
      onSave={onSave}
    />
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

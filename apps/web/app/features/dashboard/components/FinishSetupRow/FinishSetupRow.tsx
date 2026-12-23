import { FINISH_SETUP } from "@flump/copy/home";
import { ListChecks } from "@flump/icons/web";
import type { FC } from "react";
import { ONBOARDING_ROUTE } from "~/features/intro/introRoutes";
import { HomeNoticeRow } from "../HomeNoticeRow/HomeNoticeRow";

/**
 * Home's way back to set-up for someone who went straight to an area that needs no figures (Marc,
 * 22 Dec 2026). It goes once set-up is finished.
 */
export const FinishSetupRow: FC = () => (
  <HomeNoticeRow
    action={FINISH_SETUP.action}
    heading={FINISH_SETUP.action}
    icon={ListChecks}
    id="finish-setup-row"
    line={FINISH_SETUP.line}
    to={ONBOARDING_ROUTE}
  />
);

import { THINGS_TO_TRY, TRY_DETAIL, TRY_NAME } from "@flump/copy/thingsToTry";
import { PLAN_TRIES } from "@flump/finance-engine/plans";
import { SlidersHorizontal } from "@flump/icons/web";
import { PageSection } from "@repo/ui";
import type { FC } from "react";
import { Link } from "react-router";
import { usePlusOn } from "~/features/plus/usePlusOn";
import { planTryPath } from "../../plans";
import { thingsToTry } from "./ThingsToTry.styles";

export const ThingsToTry: FC = () => {
  const classes = thingsToTry();
  const plusOn = usePlusOn();
  return (
    <PageSection
      description={THINGS_TO_TRY.description}
      domain="budget"
      icon={SlidersHorizontal}
      id="things-to-try"
      title={THINGS_TO_TRY.title}
    >
      {plusOn ? <p className={classes.plus}>{THINGS_TO_TRY.plus}</p> : null}
      <ul className={classes.list}>
        {PLAN_TRIES.map((option) => (
          <li key={option}>
            <Link
              className={classes.link}
              data-testid={`try-${option}`}
              id={`try-${option}`}
              to={planTryPath(option)}
            >
              <span className={classes.name}>{TRY_NAME[option]}</span>
              <span className={classes.detail}>{TRY_DETAIL[option]}</span>
            </Link>
          </li>
        ))}
      </ul>
    </PageSection>
  );
};

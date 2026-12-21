import { ASSUMPTIONS } from "@flump/copy/retirement";
import { WORKPLACE_SALARY_NOT_SET_TEXT } from "@flump/finance-engine/retirement";
import type { FC } from "react";
import { Link } from "react-router";
import { link, text } from "./WorkplaceSalaryNotSet.styles";

/** The Pension page's details section, where the salary and rates are saved. */
export const PENSION_DETAILS_PATH = "/app/pension#pension-details";

/** The sentence lives in the engine, so the mobile app says the same (E12 S21). */
export { WORKPLACE_SALARY_NOT_SET_TEXT };

/**
 * Shown under the Retirement projection when a workplace pension rate is saved but no salary is
 * (`workplaceSalaryNotSet`): the contribution in pounds cannot be worked out, so the projection
 * leaves it out and says so, rather than using a silent £0 (system audit leftovers, item 1).
 */
export const WorkplaceSalaryNotSet: FC = () => (
  <p className={text()}>
    {WORKPLACE_SALARY_NOT_SET_TEXT}{" "}
    <Link className={link()} to={PENSION_DETAILS_PATH}>
      {ASSUMPTIONS.addSalary}
    </Link>
  </p>
);

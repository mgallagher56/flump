import { BUSINESS_ADD } from "@flump/copy/spaces";
import { Briefcase, Receipt } from "@flump/icons/web";

import { BUSINESS_COSTS_ROUTE, BUSINESS_PAYMENTS_ROUTE } from "../navConfig";
import { ADD_PARAM } from "../quickActions";

/** What the add button offers inside the business. The ids are those of the pages' own actions. */
export const BUSINESS_ADDS = [
  {
    id: "business-add-payment",
    label: BUSINESS_ADD.payment,
    icon: Receipt,
    href: `${BUSINESS_PAYMENTS_ROUTE}?${ADD_PARAM}=1`,
  },
  {
    id: "business-add-cost",
    label: BUSINESS_ADD.cost,
    icon: Briefcase,
    href: `${BUSINESS_COSTS_ROUTE}?${ADD_PARAM}=1`,
  },
] as const;

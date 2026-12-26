import { BUSINESS_ADD } from "@flump/copy/spaces";
import { Briefcase, CalendarDays, Coins, Receipt } from "@flump/icons/web";

import {
  BUSINESS_COSTS_ROUTE,
  BUSINESS_DATES_ROUTE,
  BUSINESS_MONEY_ROUTE,
  BUSINESS_PAYMENTS_ROUTE,
} from "../navConfig";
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
  {
    id: "business-add-money-in",
    label: BUSINESS_ADD.moneyIn,
    icon: Coins,
    href: `${BUSINESS_MONEY_ROUTE}?${ADD_PARAM}=1`,
  },
  {
    id: "business-add-date",
    label: BUSINESS_ADD.date,
    icon: CalendarDays,
    href: `${BUSINESS_DATES_ROUTE}?${ADD_PARAM}=1`,
  },
] as const;

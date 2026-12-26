import type { BusinessOverviewResponse } from "@flump/api-contract";
import type { BusinessFaces } from "@flump/copy/businessPeople";
import type { PageAction } from "@repo/ui";
import type { ReactElement } from "react";
import type { BusinessForms, BusinessRecordKind } from "./useBusinessForms";

export interface BusinessPageKit extends Omit<BusinessOverviewResponse, "currency" | "business"> {
  currency: string;
  today: string;
  faces: BusinessFaces;
  isOwner: boolean;
  adds: Record<BusinessRecordKind, PageAction>;
  forms: BusinessForms;
  money: (amount: number, currency?: string) => string;
  nameOf: (memberId: string | null) => string;
  owed: ReactElement;
}

export type BusinessPageBody = (kit: BusinessPageKit) => ReactElement;

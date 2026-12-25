import { selectHomeCardsFromRows } from "@flump/finance-engine/home-cards";
import type { HomeCards } from "@flump/finance-engine/home-cards";
import { useMemo } from "react";
import { useTaxRecordsQuery } from "../../data/taxRecords";
import type { HomeDataState } from "./useHomeData";

export interface HomeTaxRecords {
  status: "ready" | "waiting" | "failed";
  /** The records, once read. */
  data: ReturnType<typeof useTaxRecordsQuery>["data"];
  retry: () => void;
}

export function useHomeCards(
  home: HomeDataState,
  offline: boolean,
): { cards: HomeCards | null; taxRecords: HomeTaxRecords } {
  const records = useTaxRecordsQuery({ enabled: !offline });
  const { data, error } = records;
  const rows = home.status === "ready" && home.rows.status === "ready" ? home.rows.value : null;
  const cards = useMemo(
    () => rows && selectHomeCardsFromRows({ ...rows, taxRecords: data }),
    [rows, data],
  );
  const status = data ? "ready" : error ? "failed" : "waiting";
  return { cards, taxRecords: { status, data, retry: () => records.refetch() } };
}

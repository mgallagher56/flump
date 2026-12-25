import type {
  BusinessBalance,
  BusinessCostDto,
  BusinessDateDto,
  BusinessMoneyInDto,
  BusinessOverviewResponse,
  BusinessPaymentDto,
  BusinessPersonDto,
} from "@flump/api-contract";
import type { BusinessDateStarter } from "@flump/copy/businessMoney";
import { owedByPerson } from "@flump/finance-engine/business-costs";
import { useEffect, useRef, useState } from "react";
import type { SaveState } from "~/hooks/useIntentSave";
import { businessAddOf, forgetAddKey } from "./addKeys";
import type { BusinessAdd } from "./addKeys";
import type { BusinessSave } from "./business";

/** Something the business keeps a list of. */
type BusinessRecord =
  | { of: "cost"; item: BusinessCostDto }
  | { of: "payment"; item: BusinessPaymentDto }
  | { of: "date"; item: BusinessDateDto }
  | { of: "money-in"; item: BusinessMoneyInDto }
  | { of: "person"; item: BusinessPersonDto };
export type BusinessRecordKind = BusinessRecord["of"];

/**
 * What is open over the page. `form` names this opening, so each starts from what is saved.
 * `version` is the one an edit sends: a change made on another device meanwhile is refused, not
 * overwritten. A first name has none.
 */
export type OpenForm =
  | {
      kind: "name";
      form: string;
      name: string | null;
      own: boolean;
      version: string | undefined;
    }
  | { kind: "own-name"; form: string; name: string | null; version: string | undefined }
  | { kind: "balance"; form: string; balance: BusinessBalance | null; version: string | undefined }
  | { kind: "new"; of: BusinessRecordKind; form: string; starter?: BusinessDateStarter }
  | { kind: "edit"; record: BusinessRecord; form: string; version: string }
  | { kind: "done"; record: BusinessRecord & { of: "date" }; form: string; version: string }
  | { kind: "delete"; record: BusinessRecord }
  | { kind: "repay"; form: string; memberId: string | null }
  | { kind: "invite" | "hand-over"; record: BusinessRecord & { of: "person" } }
  | { kind: "leave" }
  | { kind: "close"; name: string };

export interface BusinessForms {
  open: OpenForm | null;
  /** Said in the form that sent the refused save, or on the page when that one has gone. */
  error: string | null;
  state: SaveState;
  close: () => void;
  send: (request: BusinessSave) => void;
  /** The record as it is saved now. Undefined once it was deleted on another device. */
  latestOf: (record: BusinessRecord) => BusinessRecord["item"] | undefined;
  nameIt: () => void;
  typeBalance: () => void;
  add: (of: BusinessRecordKind, starter?: BusinessDateStarter) => void;
  edit: (record: BusinessRecord) => void;
  finish: (item: BusinessDateDto) => void;
  remove: (record: BusinessRecord) => void;
  repay: (memberId: string | null) => void;
  ownName: () => void;
  invite: (item: BusinessPersonDto) => void;
  handOver: (item: BusinessPersonDto) => void;
  leave: () => void;
  closeBusiness: () => void;
}

const newForm = () => crypto.randomUUID();

const isChange = (open: OpenForm | null) =>
  open?.kind === "edit" || open?.kind === "done" || open?.kind === "hand-over";

const isOfBusiness = (
  open: OpenForm | null,
): open is Extract<OpenForm, { kind: "name" | "own-name" | "balance" }> =>
  open?.kind === "name" || open?.kind === "own-name" || open?.kind === "balance";

const isAboutBusiness = (open: OpenForm | null) =>
  open?.kind === "balance" ||
  (open?.kind === "name" && !open.own) ||
  open?.kind === "own-name" ||
  open?.kind === "leave" ||
  open?.kind === "close";

const joinedAtOf = (item: BusinessRecord["item"] | undefined) =>
  item && "joinedAt" in item ? item.joinedAt : null;

/**
 * Which form is open over a page of the business, and what became of its save. Every form is
 * opened, saved, refused and closed in the same way.
 */
export function useBusinessForms(
  {
    business,
    costs,
    payments,
    dates,
    moneyIn,
    people,
    access,
  }: Omit<BusinessOverviewResponse, "currency">,
  state: SaveState,
  save: (request: BusinessSave) => void,
): BusinessForms {
  const [open, setOpen] = useState<OpenForm | null>(null);
  // Which form (null for the page itself) sent the last save: only that one closes when it lands,
  // or shows why it was refused. Each opening is a new object, so an older one never matches.
  const [sentFrom, setSentFrom] = useState<OpenForm | null | undefined>(undefined);
  const [landed, setLanded] = useState(state.count);
  /** The add on its way, with the counts as it was sent. */
  const adding = useRef<{ add: BusinessAdd; answers: number; count: number } | null>(null);
  const { answers, count, keyUsed } = state;
  useEffect(() => {
    const sent = adding.current;
    if (sent === null || sent.answers === answers) {
      return;
    }
    adding.current = null;
    if (sent.count !== count || keyUsed) {
      forgetAddKey(sent.add);
    }
  }, [answers, count, keyUsed]);

  const saved = {
    cost: costs,
    payment: payments,
    date: dates,
    "money-in": moneyIn,
    person: people,
  };
  const latestOf = ({ of, item }: BusinessRecord): BusinessRecord["item"] | undefined =>
    saved[of].find(({ id }) => id === item.id);
  const openRecord = open !== null && "record" in open ? open.record : undefined;
  const latestRecord = openRecord && latestOf(openRecord);
  const latest = isOfBusiness(open) ? business : latestRecord;

  if (landed !== state.count) {
    setLanded(state.count);
    setSentFrom(undefined);
    if (open !== null && sentFrom === open) {
      setOpen(null);
    }
  } else if (openRecord && !latestRecord) {
    // Deleted on another device. A refused edit is then said on the page. A delete did its job.
    setOpen(null);
    setSentFrom(sentFrom === open && isChange(open) ? null : undefined);
  } else if (
    (open?.kind === "repay" &&
      !owedByPerson(payments).some(({ memberId }) => memberId === open.memberId)) ||
    (open?.kind === "invite" && joinedAtOf(latestRecord) !== null) ||
    (!business && isAboutBusiness(open))
  ) {
    setOpen(null);
    setSentFrom(sentFrom === open ? null : undefined);
  } else if (open?.kind === "close" && business && business.name !== open.name) {
    const again = { ...open, name: business.name };
    setOpen(again);
    if (sentFrom === open) {
      setSentFrom(again);
    }
  } else if (
    state.conflict &&
    open !== null &&
    "version" in open &&
    sentFrom === open &&
    latest?.updatedAt !== open.version
  ) {
    // Changed somewhere else: keep what was typed, and let the next save replace the latest.
    const version = latest?.updatedAt;
    if (isOfBusiness(open)) {
      const again = { ...open, version };
      setOpen(again);
      setSentFrom(again);
    } else if (version) {
      const again = { ...open, version };
      setOpen(again);
      setSentFrom(again);
    }
  }

  const close = () => {
    // A form stays until its save is answered, so a refusal always has somewhere to be said.
    if (!state.saving) {
      setOpen(null);
    }
  };
  const send = (request: BusinessSave) => {
    // One at a time: a second would throw away the first one's answer.
    if (state.saving) {
      return;
    }
    setSentFrom(open);
    const add = businessAddOf(request.intent);
    adding.current = add ? { add, answers, count } : null;
    save(request);
  };
  const error = sentFrom === open ? state.error : null;

  const ownName = () =>
    setOpen({
      kind: "own-name",
      form: newForm(),
      name: business?.ownerName ?? null,
      version: business?.updatedAt,
    });

  return {
    open,
    error,
    state: { ...state, error },
    close,
    send,
    latestOf,
    nameIt: () =>
      setOpen({
        kind: "name",
        form: newForm(),
        name: business?.name ?? null,
        own: access === null || access.role === "owner",
        version: business?.updatedAt,
      }),
    typeBalance: () =>
      setOpen({
        kind: "balance",
        form: newForm(),
        balance: business?.balance ?? null,
        version: business?.updatedAt,
      }),
    add: (of, starter) => setOpen({ kind: "new", of, form: newForm(), starter }),
    edit: (record) =>
      setOpen({ kind: "edit", record, form: newForm(), version: record.item.updatedAt }),
    finish: (item) =>
      setOpen({
        kind: "done",
        record: { of: "date", item },
        form: newForm(),
        version: item.updatedAt,
      }),
    remove: (record) => setOpen({ kind: "delete", record }),
    repay: (memberId) => setOpen({ kind: "repay", form: newForm(), memberId }),
    ownName,
    invite: (item) => setOpen({ kind: "invite", record: { of: "person", item } }),
    handOver: (item) =>
      business?.ownerName
        ? setOpen({ kind: "hand-over", record: { of: "person", item } })
        : ownName(),
    leave: () => setOpen({ kind: "leave" }),
    closeBusiness: () => business && setOpen({ kind: "close", name: business.name }),
  };
}

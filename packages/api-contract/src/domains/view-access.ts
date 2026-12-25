import { z } from "zod";
import { Currency, IsoDate, IsoDateTime, ResponseMoney, Uuid } from "../primitives.js";
import { TAX_RECORD_TYPES } from "./tax.js";

/**
 * View-only access (Marc, 25 Dec 2026; docs/legal/dpia-view-only-access.md): a person lets one named
 * person, such as their accountant, look at chosen parts of their finances for a set time. The giver
 * passes the link on themselves. The viewer signs in to an account of their own and can only look.
 *
 * Two sides, never mixed: `/view-access` is what the caller has given, and `/viewed-access` is what
 * the caller has been given. Stopping and leaving stay open while the area is switched off.
 */

/** How long a link nobody has opened works. */
export const VIEW_ACCESS_LINK_TTL_DAYS = 7;
/** How many a person can have open at once, until the price is decided. */
export const VIEW_ACCESS_MAX_OPEN = 5;

export const VIEW_ACCESS_KINDS = ["accountant", "adviser", "other"] as const;
export const ViewAccessKind = z.enum(VIEW_ACCESS_KINDS);
export type ViewAccessKind = z.infer<typeof ViewAccessKind>;

/** The same keys as the engine's `VIEW_ACCESS_PARTS`; a contract test keeps the two alike. */
export const VIEW_ACCESS_PART_KEYS = ["pay", "accounts", "budget"] as const;
export const ViewAccessPartKey = z.enum(VIEW_ACCESS_PART_KEYS);
export type ViewAccessPartKey = z.infer<typeof ViewAccessPartKey>;

export const VIEW_ACCESS_MONTHS = [1, 3, 12] as const;
export const ViewAccessMonths = z.literal(VIEW_ACCESS_MONTHS);
export type ViewAccessMonths = z.infer<typeof ViewAccessMonths>;

/** "2026/27". */
const ViewAccessTaxYearKey = z
  .string()
  .regex(/^\d{4}\/\d{2}$/, "must be a tax year such as 2026/27");

const unique = (values: ReadonlyArray<string>) => new Set(values).size === values.length;

const choiceFields = {
  parts: z.array(ViewAccessPartKey).max(VIEW_ACCESS_PART_KEYS.length).refine(unique, "no repeats"),
  /** The tax years whose Self Assessment records can be seen. */
  taxYears: z.array(ViewAccessTaxYearKey).max(20).refine(unique, "no repeats"),
};
const choosesSomething = (choice: { parts: Array<string>; taxYears: Array<string> }) =>
  choice.parts.length + choice.taxYears.length > 0;
const CHOOSE_SOMETHING = "Choose at least one thing they can see";

/** A raw link token: 32 random bytes, base64url without padding (43 characters). */
export const ViewAccessToken = z.string().regex(/^[A-Za-z0-9_-]{43}$/);

/** Access the caller has given. */
export const ViewAccessDto = z.strictObject({
  id: Uuid,
  /** Null once the viewer has deleted their account or asked for it to be removed. */
  email: z.string().nullable(),
  kind: ViewAccessKind,
  ...choiceFields,
  /**
   * `waiting`: the link has not been opened. `open`: they can look. `ended`: stopped, left or run
   * out. A link that nobody opened in time is not listed.
   */
  status: z.enum(["waiting", "open", "ended"]),
  givenAt: IsoDateTime,
  /** The last day they can look. */
  endsOn: IsoDate,
  /** When the unopened link stops working; null once it is opened. */
  linkExpiresAt: IsoDateTime.nullable(),
  /** Days only, never a time (the privacy notice promises it). */
  firstLookedOn: IsoDate.nullable(),
  lastLookedOn: IsoDate.nullable(),
  /** The day it ended, or null while it has not. */
  endedOn: IsoDate.nullable(),
});
export type ViewAccessDto = z.infer<typeof ViewAccessDto>;

/** GET /view-access: everything the caller has given, newest first. */
export const ViewAccessListResponse = z.strictObject({
  items: z.array(ViewAccessDto),
  /** The tax years with records, newest first: the ones that can be ticked. */
  taxYears: z.array(ViewAccessTaxYearKey),
});
export type ViewAccessListResponse = z.infer<typeof ViewAccessListResponse>;

/** POST /view-access */
export const GiveViewAccessRequest = z
  .strictObject({
    /** Sent as typed; kept trimmed and in lower case, as the address is compared. */
    email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
    kind: ViewAccessKind,
    ...choiceFields,
    months: ViewAccessMonths,
  })
  .refine(choosesSomething, { message: CHOOSE_SOMETHING, path: ["parts"] });
export type GiveViewAccessRequest = z.infer<typeof GiveViewAccessRequest>;

/** POST /view-access: the only response that carries the raw token, shown once. */
export const GiveViewAccessResponse = z.strictObject({
  access: ViewAccessDto,
  token: ViewAccessToken,
});
export type GiveViewAccessResponse = z.infer<typeof GiveViewAccessResponse>;

/**
 * PATCH /view-access/:id. Says what to add and what to take away, never the whole list, so a page
 * left open cannot put back what was removed on another. Adding, or sending `months` (a new end,
 * counted from today), needs a recent sign-in. Taking away does not.
 */
export const UpdateViewAccessRequest = z
  .strictObject({
    add: z.strictObject(choiceFields).optional(),
    remove: z.strictObject(choiceFields).optional(),
    months: ViewAccessMonths.optional(),
  })
  .refine(
    ({ add, remove }) =>
      !add?.parts.some((part) => remove?.parts.includes(part)) &&
      !add?.taxYears.some((year) => remove?.taxYears.includes(year)),
    { message: "Add or remove a thing, not both", path: ["add"] },
  );
export type UpdateViewAccessRequest = z.infer<typeof UpdateViewAccessRequest>;

/** Stopping and leaving: the same answer when there was nothing left to end. */
export const ViewAccessDoneResponse = z.strictObject({ success: z.literal(true) });
export type ViewAccessDoneResponse = z.infer<typeof ViewAccessDoneResponse>;
export const ViewAccessEmptyRequest = z.strictObject({});
export type ViewAccessEmptyRequest = z.infer<typeof ViewAccessEmptyRequest>;

/** POST /view-access/preview: the caller's own figures, exactly as a viewer would be sent them. */
export const PreviewViewAccessRequest = z.strictObject(choiceFields);
export type PreviewViewAccessRequest = z.infer<typeof PreviewViewAccessRequest>;

/** The same kinds as the engine's `VIEW_ACCESS_RECORD_KINDS`; a contract test keeps the two alike. */
export const VIEW_ACCESS_RECORD_KIND_KEYS = [
  "income",
  "cost",
  "broughtForward",
  "pension",
] as const;
const RecordGroupDto = z.enum(["self-employed", "rental", "savings", "paye", "pension"]);
const RecordKindDto = z.enum(VIEW_ACCESS_RECORD_KIND_KEYS);

const RowDto = z.strictObject({
  name: z.string(),
  amount: ResponseMoney.nullable(),
  sharePercent: z.number().nullable(),
  belowZero: z.boolean(),
});
const listFields = { rows: z.array(RowDto), total: ResponseMoney.nullable() };
const ListDto = z.strictObject(listFields);
const AccountListDto = z.strictObject({ ...listFields, notCounted: z.array(RowDto) });

/** The rates to name beside a worked-out figure; null when they are its year's confirmed ones. */
const RatesNoticeDto = z
  .strictObject({
    calendarYear: ViewAccessTaxYearKey,
    ratesYear: ViewAccessTaxYearKey,
    isFallback: z.boolean(),
    reason: z.literal("after-latest-supported").optional(),
    kind: z.literal("provisional").optional(),
  })
  .nullable();

/** The engine's `ViewAccessFigures`, field for field: strict, so nothing extra can be sent. */
export const ViewAccessFiguresDto = z.strictObject({
  accounts: z
    .strictObject({
      netWorth: ResponseMoney.nullable(),
      countsPensions: z.boolean(),
      homeValueMissing: z.boolean(),
      own: AccountListDto,
      owe: AccountListDto,
    })
    .nullable(),
  budget: z
    .strictObject({
      month: z.discriminatedUnion("kind", [
        z.strictObject({
          kind: z.enum(["leftOver", "short", "incomeOnly"]),
          figure: ResponseMoney,
          leavesOut: z.string().nullable(),
        }),
        z.strictObject({ kind: z.literal("unset") }),
        z.strictObject({ kind: z.literal("refused"), notice: z.string() }),
      ]),
      breathingRoomMonths: z.number().nullable(),
      moneyIn: ListDto,
      moneyOut: ListDto,
      moneyOutHasSavings: z.boolean(),
    })
    .nullable(),
  pay: z
    .strictObject({
      salary: ResponseMoney.nullable(),
      takeHomeMonthly: ResponseMoney.nullable(),
      deductions: z
        .strictObject({
          incomeTax: ResponseMoney,
          nationalInsurance: ResponseMoney,
          pension: ResponseMoney,
          studentLoan: ResponseMoney,
        })
        .nullable(),
      pensionMonthly: ResponseMoney.nullable(),
    })
    .nullable(),
  taxYears: z.array(
    z.strictObject({
      taxYear: ViewAccessTaxYearKey,
      records: z.array(
        z.strictObject({
          group: RecordGroupDto,
          kind: RecordKindDto,
          type: z.enum(TAX_RECORD_TYPES),
          category: z.string(),
          name: z.string(),
          amount: ResponseMoney,
        }),
      ),
      /** What the records of each group and kind add up to, in the order to show them. */
      totals: z.array(
        z.strictObject({ group: RecordGroupDto, kind: RecordKindDto, total: ResponseMoney }),
      ),
      estimate: z
        .strictObject({
          bill: ResponseMoney.nullable(),
          billDue: IsoDate,
          missing: z.array(z.string()).readonly(),
          notice: z.string().nullable(),
          ratesNotice: RatesNoticeDto,
        })
        .nullable(),
    }),
  ),
  /** For worked-out pay, here or in the budget. Each tax estimate has its own. */
  ratesNotice: RatesNoticeDto,
});
export type ViewAccessFiguresDto = z.infer<typeof ViewAccessFiguresDto>;

/** POST /viewed-access/open: opens a link for the signed-in caller. */
export const OpenViewAccessRequest = z.strictObject({ token: ViewAccessToken });
export type OpenViewAccessRequest = z.infer<typeof OpenViewAccessRequest>;
export const OpenViewAccessResponse = z.strictObject({ id: Uuid });
export type OpenViewAccessResponse = z.infer<typeof OpenViewAccessResponse>;

/** One person whose finances the caller can look at. */
export const ViewedAccessDto = z.strictObject({
  id: Uuid,
  /** The giver's first name, or null when they have not saved one. */
  name: z.string().nullable(),
  /** The last day the caller can look. */
  endsOn: IsoDate,
});
export type ViewedAccessDto = z.infer<typeof ViewedAccessDto>;

/** GET /viewed-access: an accountant's list of clients. Ended access is not in it. */
export const ViewedAccessListResponse = z.strictObject({ items: z.array(ViewedAccessDto) });
export type ViewedAccessListResponse = z.infer<typeof ViewedAccessListResponse>;

/** GET /viewed-access/:id */
export const ViewedAccessResponse = z.strictObject({
  access: ViewedAccessDto,
  /** The currency of every figure: the giver's own, which may not be the viewer's. */
  currency: Currency,
  figures: ViewAccessFiguresDto,
});
export type ViewedAccessResponse = z.infer<typeof ViewedAccessResponse>;

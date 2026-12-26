import {
  getUkCalendarDate,
  isCheckInDue,
  MCP_NOTICE,
  nextCheckInDate,
  PortfolioSnapshot,
} from "@flump/finance-engine";
import { z } from "zod";
import { defineFlumpTool } from "../../define-tool.js";
import { MAX_CHECK_IN_ROWS } from "../../types.js";
import { indexAccounts, round2 } from "./common.js";

const MAX_ACCOUNTS_TO_RECORD = 50;

const result = z.object({
  rows: z.array(
    z.object({
      /** The month the check-in covered, YYYY-MM (UK time). */
      month: z.string(),
      /** completed: the user finished it; started: a balance was saved in it but it was not finished. */
      status: z.enum(["completed", "started"]),
      /** When the user finished it (ISO date and time); null while it is only started. */
      completedAt: z.string().nullable(),
      /** How many of the user's accounts have a month-end balance for that month now. */
      accountsWithBalance: z.number(),
    }),
  ),
  rowCount: z.number(),
  /** The latest month a check-in was finished for, or null when none has been. */
  latestCompletedMonth: z.string().nullable(),
  thisMonth: z.object({
    month: z.string(),
    completed: z.boolean(),
    due: z.boolean(),
    nextDate: z.string(),
    checkInDay: z.number().nullable(),
    accountsToRecord: z.array(
      z.object({
        id: z.string(),
        label: z.string(),
        isJoint: z.boolean(),
        savedBalance: z.number().nullable(),
      }),
    ),
    accountsToRecordCount: z.number(),
  }),
});

export const listCheckIns = defineFlumpTool({
  name: "list_check_ins",
  title: "Check-in history",
  description:
    "The user's monthly check-ins, newest month first, up to 120: the month each covered, whether the user finished it or only started it, when they finished it, and how many of their accounts have a month-end balance for that month. A month can have balances without a check-in (a connected bank or an edit saves them too). thisMonth says whether this month's check-in is due, when the next one is and which accounts still need a balance (up to 50 listed, with the count of all). To do the check-in, ask the user for each of those balances, then stage each as a balance add and a check_in add last, with stage_changes. With more than 50, save the first ones without a check_in, then call this again. savedBalance is the whole balance, joint or not, with a debt negative, and is the figure to send when the user says an account has not changed. nextDate suits a reminder, if the user asks for one and you can set it.",
  input: {},
  result,
  maxTokens: 9000,
  async handler(_input, ctx) {
    const { userId } = ctx.token;
    const [stored, checkInDay, raw, coverage] = await Promise.all([
      ctx.dataProvider.getCheckIns(userId, { limit: MAX_CHECK_IN_ROWS }),
      ctx.dataProvider.getCheckInDay(userId),
      ctx.dataProvider.getAccounts(userId),
      ctx.dataProvider.getDataCoverage(userId),
    ]);
    const checkIns = stored.slice(0, MAX_CHECK_IN_ROWS);
    const rows = checkIns
      .map((c) => ({
        month: c.month,
        status: c.completedAt === null ? ("started" as const) : ("completed" as const),
        completedAt: c.completedAt,
        accountsWithBalance: c.accountsWithBalance,
      }))
      .sort((a, b) => b.month.localeCompare(a.month));
    const latestCompletedMonth = rows.find((r) => r.status === "completed")?.month ?? null;
    const today = getUkCalendarDate(new Date());
    const month = today.slice(0, 7);
    const schedule = { today, checkInDay, lastRecordedMonth: latestCompletedMonth };
    const index = indexAccounts(ctx, new PortfolioSnapshot(raw, []).getResolvedAccounts());
    const manual = new Map(
      raw.flatMap((a) => (a.connectionId == null && a.closedOn == null ? [[String(a.id), a]] : [])),
    );
    const recorded = new Set(coverage.flatMap((c) => (c.lastMonth >= month ? [c.accountId] : [])));
    const toRecord = index.accounts.filter((a) => manual.has(a.id) && !recorded.has(a.id));
    return {
      result: {
        rows,
        rowCount: rows.length,
        latestCompletedMonth,
        thisMonth: {
          month,
          completed: latestCompletedMonth === month,
          due: manual.size > 0 && isCheckInDue(schedule),
          nextDate: nextCheckInDate(schedule),
          checkInDay,
          accountsToRecord: toRecord.slice(0, MAX_ACCOUNTS_TO_RECORD).map((a) => {
            const { balance, ownership } = manual.get(a.id) ?? {};
            return {
              id: index.idOf("acc", a.id),
              label: index.labelOf(a),
              isJoint: ownership === "joint",
              savedBalance: balance == null ? null : round2(Number(balance)),
            };
          }),
          accountsToRecordCount: toRecord.length,
        },
      },
      provenance: {
        rows: "snapshot_checkins",
        accountsWithBalance: "account_details",
        thisMonth: "snapshot_checkins",
      },
      notice: MCP_NOTICE,
    };
  },
});

/** The `result` schema inside this tool's output envelope, exported for typed test reads. */
export { result as listCheckInsResult };

import { z } from "zod";
import { Uuid } from "../primitives.js";

export const GOAL_ORDER_LIMIT = 30;

export const GoalOrderEntry = z.strictObject({ kind: z.enum(["goal", "debt"]), id: Uuid });
export type GoalOrderEntry = z.infer<typeof GoalOrderEntry>;

export const SavedGoalOrder = z.array(z.object({ kind: z.string(), id: z.string() }));

export const GoalOrder = z
  .array(GoalOrderEntry)
  .max(GOAL_ORDER_LIMIT)
  .refine((order) => new Set(order.map(({ kind, id }) => `${kind}:${id}`)).size === order.length, {
    message: "Each goal or debt may appear once.",
  });

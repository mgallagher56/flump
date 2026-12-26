import type { BusinessCostDto } from "@flump/api-contract";
import { formatCurrency } from "@flump/format";
import type { EntityManager } from "typeorm";
import type {
  ChangeCall,
  ChangeScope,
  FieldsRefusal,
  ReviewField,
  ReviewValue,
} from "../../changes/change-handler";
import type { BusinessCost } from "../../entities/business-cost.entity";
import type { BusinessPayment } from "../../entities/business-payment.entity";
import type { JsonObject, JsonValue, StagedChange } from "../../entities/import-batch.entity";
import { ownBusiness } from "./business-access";

export const originalOf = (row: BusinessCost | BusinessPayment): BusinessCostDto["original"] =>
  row.originalAmount !== null && row.originalCurrency !== null
    ? { amount: row.originalAmount, currency: row.originalCurrency, rate: row.rate }
    : null;

const savedCounts = new WeakMap<ChangeCall, Map<string, Promise<number>>>();

export async function capRefusal(
  em: EntityManager,
  userId: string,
  change: StagedChange,
  scope: ChangeScope,
  entity: typeof BusinessCost | typeof BusinessPayment,
  max: number,
): Promise<FieldsRefusal | null> {
  if (change.action !== "add") {
    return null;
  }
  const adds = scope.changes.filter((row) => row.kind === change.kind && row.action === "add");
  const earlier = adds.findIndex((row) => row.ref === change.ref);
  if (earlier < 1) {
    return null;
  }
  const counts = savedCounts.get(scope.call) ?? new Map<string, Promise<number>>();
  savedCounts.set(scope.call, counts);
  const saved =
    counts.get(change.kind) ??
    ownBusiness(em, userId).then((business) =>
      business ? em.getRepository(entity).count({ where: { businessId: business.id } }) : 0,
    );
  counts.set(change.kind, saved);
  return (await saved) + earlier >= max ? { code: "locked" } : null;
}

export function editedBefore(prior: JsonObject, edited: object): JsonObject {
  return Object.fromEntries(Object.keys(edited).map((name) => [name, prior[name] ?? null]));
}

type Format = ReviewField["format"];

const reviewValue = (value: JsonValue | undefined): ReviewValue =>
  typeof value === "string" || typeof value === "number" ? value : null;

function shown(fields: JsonObject): JsonObject {
  const { original, ...rest } = fields;
  if (original === undefined) {
    return rest;
  }
  if (typeof original !== "object" || original === null || Array.isArray(original)) {
    return { ...rest, originalPrice: null, rate: null };
  }
  const { amount, currency, rate } = original;
  return {
    ...rest,
    originalPrice: formatCurrency(Number(amount), String(currency), { fractionDigits: 2 }),
    rate: rate ?? null,
  };
}

export function reviewFields(
  formats: ReadonlyArray<[string, Format]>,
  change: StagedChange,
  current: JsonObject | null,
): Array<ReviewField> {
  const before = shown(current ?? change.prior ?? {});
  const after = shown(change.fields ?? {});
  return formats.flatMap(([name, format]) => {
    const field = {
      name,
      before: change.action === "add" ? null : reviewValue(before[name]),
      after: change.action === "delete" ? null : reviewValue(after[name]),
      format,
    };
    const isShown =
      change.action === "edit" ? name in after : field.before !== null || field.after !== null;
    return isShown ? [field] : [];
  });
}

export function changeName(change: StagedChange, current: JsonObject | null): string {
  const { name } = (change.action === "add" ? change.fields : (current ?? change.prior)) ?? {};
  return typeof name === "string" ? name.trim() : "";
}

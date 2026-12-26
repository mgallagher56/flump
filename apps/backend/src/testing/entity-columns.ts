import { getMetadataArgsStorage } from "typeorm";
import type { ColumnMetadataArgs } from "typeorm/metadata-args/ColumnMetadataArgs";

export function withParents(entity: unknown): Array<unknown> {
  const chain: Array<unknown> = [];
  for (let c = entity; typeof c === "function" && c !== Function.prototype;) {
    chain.push(c);
    c = Object.getPrototypeOf(c);
  }
  return chain;
}

export function columnsOf(entity: unknown): Array<ColumnMetadataArgs> {
  const chain = withParents(entity);
  return getMetadataArgsStorage().columns.filter((c) => chain.includes(c.target));
}

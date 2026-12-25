import {
  DEFAULT_COUNTRY,
  featureAllowedInCountry,
  FeatureState,
  isFeatureKey,
  UK_ONLY_FEATURES,
} from "@flump/api-contract";
import type { FeatureKey } from "@flump/api-contract";
import type { EntityManager } from "typeorm";
import { z } from "zod";
import { isBetaAdmin } from "../auth/beta-access";
import { parseRows } from "../common/parse-rows";
import { effectiveStateOf, isOnFor } from "./switches";
import type { Switches } from "./switches";

/** The rules one area is held to. */
type AreaRules = Pick<Switches, "defaults" | "partOf" | "envAllows">;

/** Runs SQL: the DataSource, or a transaction's own manager. */
type Queries = Pick<EntityManager, "query">;

const StateRow = z.object({ key: z.string(), state: FeatureState });
const CountryRow = z.object({ country: z.string() });

/** The states the owner set. A key the code no longer has (a retired flag) is ignored. */
export async function readFeatureStates(
  db: Queries,
): Promise<ReadonlyMap<FeatureKey, FeatureState>> {
  const rows = parseRows(
    "features.states",
    StateRow,
    await db.query(`SELECT "key", "state" FROM "feature_states"`),
  );
  const saved = new Map<FeatureKey, FeatureState>();
  for (const row of rows) {
    if (isFeatureKey(row.key)) {
      saved.set(row.key, row.state);
    }
  }
  return saved;
}

/** The person's country. Someone with no profile yet is in the UK, as every new profile starts. */
export async function readCountry(db: Queries, userId: string): Promise<string> {
  const rows = parseRows(
    "features.country",
    CountryRow,
    await db.query(`SELECT "country" FROM "user_profiles" WHERE "user_id" = $1 LIMIT 1`, [userId]),
  );
  return rows[0]?.country ?? DEFAULT_COUNTRY;
}

/**
 * Whether an area is on for a person: the flag allows it, so does the area's older switch, if it
 * has one (Switches.envAllows), and so does their country, read only for an area built on UK rules.
 */
export async function areaIsOn(
  switches: AreaRules,
  key: FeatureKey,
  userId: string,
  saved: ReadonlyMap<FeatureKey, FeatureState>,
  countryOf: () => Promise<string>,
): Promise<boolean> {
  if (
    !isOnFor(effectiveStateOf(switches, key, saved), isBetaAdmin(process.env, userId)) ||
    !switches.envAllows(key, process.env, userId)
  ) {
    return false;
  }
  return !UK_ONLY_FEATURES.includes(key) || featureAllowedInCountry(key, await countryOf());
}

/**
 * The same answer from inside a transaction, on its own connection: asking FeatureStatesService
 * there could wait for a second one from a pool that transactions have used up.
 */
export const isAreaOnIn = async (
  em: Queries,
  switches: AreaRules,
  key: FeatureKey,
  userId: string,
): Promise<boolean> =>
  areaIsOn(switches, key, userId, await readFeatureStates(em), () => readCountry(em, userId));

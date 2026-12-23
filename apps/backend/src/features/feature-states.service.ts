import {
  FEATURE_KEYS,
  featureAllowedInCountry,
  UK_ONLY_FEATURES,
  usesUkRules,
} from "@flump/api-contract";
import type { FeatureKey, FeatureState } from "@flump/api-contract";
import { Injectable, Logger, ServiceUnavailableException } from "@nestjs/common";
import { DataSource } from "typeorm";
import { isBetaAdmin } from "../auth/beta-access";
import { envAllows, envAllowsEveryone } from "./env-ceilings";
import { effectiveStateOf, featuresOnFor } from "./feature-flags";
import { areaIsOn, readCountry, readFeatureStates } from "./feature-reads";

/**
 * How long a read of `feature_states` is reused. The table is a handful of rows the owner changes
 * by hand, and the gate runs on every request to a flagged route, so one read serves every request
 * for this long. A change takes effect on every instance within this time.
 */
export const FEATURE_STATES_TTL_MS = 30_000;

/** The most people whose country is kept between reads; past it the oldest is dropped. */
const COUNTRY_CACHE_LIMIT = 10_000;

/**
 * The rollout flags (owner choice 12 Dec 2026). Reads the states the owner set, falls back to
 * FEATURE_DEFAULTS, and answers which areas are on for a caller. Testers are the beta admins
 * (`BETA_ADMIN_USER_IDS`); no user id is stored for this.
 */
@Injectable()
export class FeatureStatesService {
  private readonly logger = new Logger(FeatureStatesService.name);
  private cached: { at: number; saved: ReadonlyMap<FeatureKey, FeatureState> } | null = null;
  private loading: Promise<ReadonlyMap<FeatureKey, FeatureState>> | null = null;
  private readonly countries = new Map<string, { at: number; country: string }>();

  constructor(private readonly dataSource: DataSource) {}

  /** Milliseconds now; a seam for the cache tests. */
  protected now(): number {
    return Date.now();
  }

  /** Drops the reused reads, so the next caller reads the states and their country again. */
  forget(): void {
    this.cached = null;
    this.countries.clear();
  }

  /**
   * The areas on for this caller, in `FEATURE_KEYS` order: the flag allows it, so does the area's
   * older switch, if it has one (env-ceilings.ts), and so does the caller's country (an area built
   * on UK rules is closed outside the UK, UK_ONLY_FEATURES).
   */
  async enabledFor(userId: string): Promise<Array<FeatureKey>> {
    const flagged = featuresOnFor(await this.saved(), isBetaAdmin(process.env, userId));
    const allowed = flagged.filter((key) => envAllows(key, process.env, userId));
    if (!allowed.some((key) => UK_ONLY_FEATURES.includes(key))) {
      return allowed;
    }
    const country = await this.countryOf(userId);
    return allowed.filter((key) => featureAllowedInCountry(key, country));
  }

  /** Whether one area is on for this caller, by the same three rules as `enabledFor`. */
  async isEnabled(key: FeatureKey, userId: string): Promise<boolean> {
    return areaIsOn(key, userId, await this.saved(), () => this.countryOf(userId));
  }

  /** Whether Flump's UK rules apply to this caller, from the same read of their country. */
  async ukRulesFor(userId: string): Promise<boolean> {
    return usesUkRules(await this.countryOf(userId));
  }

  /**
   * The areas on for everyone, in `FEATURE_KEYS` order (GET /features/public, no caller): the flag
   * is `on`, not `testers`, and the older switch is open to all, not only to an allow-list.
   */
  async onForEveryone(): Promise<Array<FeatureKey>> {
    const saved = await this.saved();
    return FEATURE_KEYS.filter(
      (key) => effectiveStateOf(key, saved) === "on" && envAllowsEveryone(key, process.env),
    );
  }

  /**
   * The saved states, read at most once per FEATURE_STATES_TTL_MS. Concurrent callers share one
   * read. When a read fails, the last good read is kept (an area does not flip because the
   * database blinked); with none yet, the request is refused with 503 rather than guessed.
   */
  private async saved(): Promise<ReadonlyMap<FeatureKey, FeatureState>> {
    const cached = this.cached;
    if (cached && this.now() - cached.at < FEATURE_STATES_TTL_MS) {
      return cached.saved;
    }
    this.loading ??= this.read().finally(() => {
      this.loading = null;
    });
    try {
      return await this.loading;
    } catch (error) {
      if (cached) {
        this.logger.warn("feature_states read failed; using the last good read");
        return cached.saved;
      }
      throw new ServiceUnavailableException(
        { code: "service_unavailable", message: "The service is busy. Please try again shortly." },
        { cause: error },
      );
    }
  }

  /**
   * The caller's country, read at most once per FEATURE_STATES_TTL_MS, so a change of country
   * reaches every instance within that time, as a change of state does. Someone with no profile
   * yet is in the UK, as every new profile starts. When a read fails, the last good read is kept;
   * with none, the request is refused with 503 rather than guessed, as for the states.
   */
  private async countryOf(userId: string): Promise<string> {
    const kept = this.countries.get(userId);
    if (kept && this.now() - kept.at < FEATURE_STATES_TTL_MS) {
      return kept.country;
    }
    let country: string;
    try {
      country = await readCountry(this.dataSource, userId);
    } catch (error) {
      if (kept) {
        // As for the states: the last good read is kept, so an area does not flip on a blip.
        this.logger.warn("user_profiles country read failed; using the last good read");
        return kept.country;
      }
      throw new ServiceUnavailableException(
        { code: "service_unavailable", message: "The service is busy. Please try again shortly." },
        { cause: error },
      );
    }
    this.countries.delete(userId);
    if (this.countries.size >= COUNTRY_CACHE_LIMIT) {
      const oldest = this.countries.keys().next().value;
      if (oldest !== undefined) {
        this.countries.delete(oldest);
      }
    }
    this.countries.set(userId, { at: this.now(), country });
    return country;
  }

  private async read(): Promise<ReadonlyMap<FeatureKey, FeatureState>> {
    const saved = await readFeatureStates(this.dataSource);
    this.cached = { at: this.now(), saved };
    return saved;
  }
}

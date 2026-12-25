import type { FeatureKey, FeatureState } from "@flump/api-contract";
import { Global, Module } from "@nestjs/common";
import type { DynamicModule } from "@nestjs/common";

type Env = Record<string, string | undefined>;

/** The areas a product can roll out in stages, and the rules for each. */
export interface Switches {
  /** Every area, in the order lists of them are sent. */
  keys: ReadonlyArray<FeatureKey>;
  /** The state of an area while the owner has set none. An area with no entry is off. */
  defaults: Readonly<Partial<Record<FeatureKey, FeatureState>>>;
  /** An area that is part of another one: never open to more people than the area it belongs to. */
  partOf: Readonly<Partial<Record<FeatureKey, FeatureKey>>>;
  /** A lock over an area from the server's own settings: a flag can never open it past this. */
  envAllows: (key: FeatureKey, env: Env, userId: string) => boolean;
  /** Whether that lock is open to everyone, an allow-list left out. */
  envAllowsEveryone: (key: FeatureKey, env: Env) => boolean;
}

/** The DI token of the product's switches. */
export const SWITCHES = "SWITCHES";

/** Provides the product's switches to every module. */
@Global()
@Module({})
export class SwitchesModule {
  static forRoot(switches: Switches): DynamicModule {
    return {
      module: SwitchesModule,
      providers: [{ provide: SWITCHES, useValue: switches }],
      exports: [SWITCHES],
    };
  }
}

/** The state of an area nobody has set. */
export const defaultStateOf = (
  switches: Pick<Switches, "defaults">,
  key: FeatureKey,
): FeatureState => switches.defaults[key] ?? "off";

/** The state the owner set, else the default. */
export function stateOf(
  switches: Pick<Switches, "defaults">,
  key: FeatureKey,
  saved: ReadonlyMap<FeatureKey, FeatureState>,
): FeatureState {
  return saved.get(key) ?? defaultStateOf(switches, key);
}

const OPENNESS: Readonly<Record<FeatureState, number>> = { off: 0, testers: 1, on: 2 };

/** The state that applies: the area's own, held to that of the area it is part of. */
export function effectiveStateOf(
  switches: Pick<Switches, "defaults" | "partOf">,
  key: FeatureKey,
  saved: ReadonlyMap<FeatureKey, FeatureState>,
): FeatureState {
  const own = stateOf(switches, key, saved);
  const whole = switches.partOf[key];
  if (!whole) {
    return own;
  }
  const outer = effectiveStateOf(switches, whole, saved);
  return OPENNESS[outer] < OPENNESS[own] ? outer : own;
}

/** Whether an area in `state` is on for a caller: `testers` only for a tester, `on` for all. */
export function isOnFor(state: FeatureState, tester: boolean): boolean {
  if (state === "on") {
    return true;
  }
  return state === "testers" && tester;
}

/** The areas on for a caller, in the order of `keys`. */
export function featuresOnFor(
  switches: Switches,
  saved: ReadonlyMap<FeatureKey, FeatureState>,
  tester: boolean,
): Array<FeatureKey> {
  return switches.keys.filter((key) => isOnFor(effectiveStateOf(switches, key, saved), tester));
}

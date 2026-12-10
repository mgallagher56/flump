/**
 * Pairs that sit closer than control-gap.spec.ts allows, on purpose or awaiting an owner call, each
 * with its reason. Keyed as the spec reports them. Remove an entry when its pair is fixed; the spec
 * fails on an entry its page no longer shows. Adding one is a guard change (AGENTS.md section 15).
 */
export const KNOWN_CONTROL_GAPS = {} as const satisfies Record<string, string>;

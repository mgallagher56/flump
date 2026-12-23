const holds: Array<Promise<unknown>> = [];

/**
 * Makes hydration wait for code that a part of the server's page needs, so that part hydrates with
 * the rest. Called while the route modules load, which is before entry.client runs. A failure never
 * stops the page: the part loads its code again itself.
 */
export function holdHydration(code: Promise<unknown>): void {
  holds.push(code.catch(() => undefined));
}

export async function hydrationHolds(): Promise<void> {
  await Promise.all(holds);
}

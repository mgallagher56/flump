/**
 * The error a promise rejects with, checked to be an instance of `type`, so a test can read its
 * response without a type assertion. Throws when the promise resolves or rejects with another
 * kind of error.
 */
export async function caught<E extends Error>(
  promise: Promise<unknown>,
  type: abstract new (...args: Array<never>) => E,
): Promise<E> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof type) {
      return error;
    }
    throw error;
  }
  throw new Error(`Expected a rejection with ${type.name}`);
}

/**
 * Saving a form again when an earlier save's answer was lost (owner, 23 December 2026), shared by
 * the account form and the combined home form.
 *
 * A save whose answer is lost (a timeout, a dropped connection) may still have landed. So a form
 * keeps one Idempotency-Key until the person is told that a save with it landed, and the next save
 * finds out:
 *
 * - nothing landed: the key is free, and this save is the first;
 * - the same request landed: the backend replays its answer and writes nothing;
 * - another one landed: the backend refuses the key, writing nothing. If it was an earlier try from
 *   this form, sending that try again replays the rows it saved, and the form saves what has
 *   changed since on top of them. If it was not this form's (the form was closed and opened again),
 *   the person is told, as only they know whether it is the same thing.
 *
 * The backend remembers a key for a day.
 */

/** A save this form sent without hearing that it landed: what went, and the values it held. */
export interface SaveTry<Body, State> {
  body: Body;
  state: State;
}

export type SettledSave =
  | { status: "saved" }
  /** Refused or not answered. The next save, with this one among its tries, settles what landed. */
  | { status: "failed"; error: unknown }
  /** An earlier save landed that this form cannot carry on from. Nothing was saved since. */
  | { status: "savedEarlier" };

/**
 * Why the backend refused a save. `keyUsed`: another request landed with its key. `invalid`: the
 * body can never save, whatever the key. `changed`: a row changed, or went, since it was read.
 */
export type SaveRefusal = "keyUsed" | "invalid" | "changed" | undefined;

/** The backend's answer: what it saved. `replayed`: an earlier request's, given again. */
export interface SaveAnswer<Saved> {
  saved: Saved;
  replayed: boolean;
}

export interface SaveOnce<Body, Try extends SaveTry<Body, unknown>, Saved> {
  body: Body;
  /** Every earlier try sent with this key while this form was open, oldest first. */
  tries: ReadonlyArray<Try>;
  key: string | undefined;
  /** Throws what the backend answered when it did not save. */
  send: (body: Body, key: string | undefined) => Promise<SaveAnswer<Saved>>;
  refusalOf: (error: unknown) => SaveRefusal;
}

/** An earlier try that landed, what it saved, and the tries sent after it. */
interface Landed<Try, Saved> {
  status: "landed";
  earlier: Try;
  saved: Saved;
  later: Array<Try>;
}

const sameBody = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** Which try landed, by sending each again: the key is used, so only that one is answered. */
async function findLanded<Body, Try extends SaveTry<Body, unknown>, Saved>(
  input: SaveOnce<Body, Try, Saved>,
): Promise<Landed<Try, Saved> | SettledSave> {
  for (const [at, earlier] of input.tries.entries()) {
    try {
      const { saved } = await input.send(earlier.body, input.key);
      return { status: "landed", earlier, saved, later: input.tries.slice(at + 1) };
    } catch (error) {
      const refusal = input.refusalOf(error);
      if (refusal !== "keyUsed" && refusal !== "invalid") {
        return { status: "failed", error };
      }
    }
  }
  return { status: "savedEarlier" };
}

/** Sends a save, or finds the earlier one that landed, for the form to save the change since. */
export async function saveOnce<Body, Try extends SaveTry<Body, unknown>, Saved>(
  input: SaveOnce<Body, Try, Saved>,
): Promise<Landed<Try, Saved> | SettledSave> {
  const { body, tries, key, send, refusalOf } = input;
  try {
    const { saved, replayed } = await send(body, key);
    if (!replayed) {
      return { status: "saved" };
    }
    const at = tries.findIndex((earlier) => sameBody(earlier.body, body));
    const earlier = tries[at];
    if (!earlier) {
      // Saved before this form opened: what it saved may have been changed or deleted since.
      return { status: "savedEarlier" };
    }
    const later = tries.slice(at + 1);
    // Something else sent after it may be saved on top of it.
    return later.every((one) => sameBody(one.body, body))
      ? { status: "saved" }
      : { status: "landed", earlier, saved, later };
  } catch (error) {
    return refusalOf(error) === "keyUsed" ? findLanded(input) : { status: "failed", error };
  }
}

/**
 * How a save on top of a landed one ended. Rows that changed again since they landed leave the
 * form's figures out of date, so it cannot carry on.
 */
export const settledOnTop = (
  result: SettledSave,
  refusalOf: (error: unknown) => SaveRefusal,
): SettledSave =>
  result.status === "failed" && refusalOf(result.error) === "changed"
    ? { status: "savedEarlier" }
    : result;

const isObject = (raw: unknown): raw is object => typeof raw === "object" && raw !== null;

/**
 * Whether a posted value is a whole form: each field of `blank`'s, of its own kind. A field that is
 * null in `blank`, or named in `nullable`, may be null.
 */
export function isWholeForm<State extends object>(
  raw: unknown,
  blank: State,
  nullable: ReadonlyArray<keyof State & string>,
): raw is State {
  if (!isObject(raw)) {
    return false;
  }
  const posted = new Map<string, unknown>(Object.entries(raw));
  return Object.entries(blank).every(
    ([key, value]) =>
      typeof posted.get(key) === typeof value ||
      (posted.get(key) === null && nullable.some((name) => name === key)),
  );
}

/**
 * The key for adding something: one until the person is told that a save with it landed, kept when
 * the form is closed, so adding again after a lost answer does not save it twice while the backend
 * remembers the key. In memory only.
 */
export interface AddKey {
  current(newKey: () => string): string;
  /** The person knows a save with this key landed: the next one added is another. */
  used(key: string | undefined): void;
}

export const rememberedAddKey = (): AddKey => {
  let kept: string | undefined;
  return {
    current: (newKey) => {
      kept ??= newKey();
      return kept;
    },
    used: (key) => {
      if (key === kept) {
        kept = undefined;
      }
    },
  };
};

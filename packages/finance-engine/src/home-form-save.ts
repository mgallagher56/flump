/**
 * Saving the combined home form when an earlier try may have saved (owner, 23 December 2026).
 *
 * A save whose answer is lost (a timeout, a dropped connection) may still have landed. Every save
 * of the form goes to one route, `POST /accounts/home-pair`, with an Idempotency-Key that is kept
 * until the person is told that a save with it landed. The backend remembers a key for a day, so
 * in that time the next save, changed or not, finds out:
 *
 * - nothing landed: the key is free, and this save is the first;
 * - the same request landed: the backend replays its answer and writes nothing;
 * - another one landed: the backend refuses the key, writing nothing. If it was an earlier try from
 *   this form, sending that try again replays the rows it saved, and what has changed since is
 *   saved on top of them, as an edit with a key made from this one. That edit's answer can be lost
 *   too, so it is saved in the same way. If it was not this form's (the form was closed and opened
 *   again), the person is told, as only they know whether this is the same home.
 */
import { homeFormRequest, newHomeForm } from "./home-form.js";
import type { HomeFormState, HomePair, HomePairBody } from "./home-form.js";

/** A save this form sent without hearing that it landed: what went, from which rows and values. */
export interface HomeFormTry {
  pair: HomePair;
  body: HomePairBody;
  state: HomeFormState;
}

export type HomeFormSaved =
  | { status: "saved" }
  /** Refused or not answered. The next save, with this one among its tries, settles what landed. */
  | { status: "failed"; error: unknown }
  /** An earlier save landed that this form cannot carry on from. Nothing was saved since. */
  | { status: "savedEarlier" };

/**
 * Why the backend refused a save. `keyUsed`: another request landed with its key. `invalid`: the
 * body can never save, whatever the key. `changed`: a row changed, or went, since it was read.
 */
export type HomeSaveRefusal = "keyUsed" | "invalid" | "changed" | undefined;

/**
 * What a save sends, or null when there is nothing to save. `unsettled`: an earlier try may have
 * landed unheard, so a form put back as it opened is not nothing. It sends its saved row with no
 * changes, and the save still finds out, by its key or the row's version.
 */
export function homeFormToSave(input: {
  pair: HomePair;
  opened: HomeFormState;
  current: HomeFormState;
  unsettled: boolean;
}): HomePairBody | null {
  const { pair, unsettled } = input;
  const request = homeFormRequest(input);
  if (request.kind === "savePair") {
    return request.body;
  }
  const row = pair.property ?? pair.mortgage;
  if (!unsettled || !row) {
    return null;
  }
  const side = {
    accountId: row.id,
    ...(row.updatedAt && { expectedUpdatedAt: row.updatedAt }),
    fields: {},
  };
  return pair.property ? { property: side } : { mortgage: side };
}

/** The rows after a save: those it sent as saved, and any it left alone as the form read them. */
const pairAfter = (before: HomePair, saved: HomePair): HomePair => {
  const others = before.otherMortgages?.map(
    (row) => saved.otherMortgages?.find((s) => s.id === row.id) ?? row,
  );
  return {
    property: saved.property ?? before.property,
    mortgage: saved.mortgage ?? before.mortgage,
    ...(others && { otherMortgages: others }),
  };
};

const sameBody = (a: HomePairBody, b: HomePairBody): boolean =>
  JSON.stringify(a) === JSON.stringify(b);

/**
 * Whether a figure or name that landed is empty now. An edit leaves an empty figure as it is
 * saved, so it cannot take back one that this form was only adding, and saving would leave it
 * without saying so. An empty name is refused.
 */
const emptiesFigure = (pair: HomePair, landed: HomeFormState, current: HomeFormState): boolean => {
  const emptied = (field: "name" | "value" | "owed") =>
    landed[field].trim() !== "" && current[field].trim() === "";
  const shareEmptied =
    (current.ownership === "joint" &&
      landed.sharePercent !== null &&
      current.sharePercent === null) ||
    (current.splitOwnership &&
      current.mortgageOwnership === "joint" &&
      landed.mortgageSharePercent !== null &&
      current.mortgageSharePercent === null);
  return (
    (pair.property !== null && (emptied("value") || emptied("name"))) ||
    (pair.mortgage !== null && emptied("owed")) ||
    shareEmptied
  );
};

/** The backend's answer: the rows as saved. `replayed`: an earlier request's, given again. */
export interface HomePairAnswer {
  pair: HomePair;
  replayed: boolean;
}

interface HomeFormSave {
  body: HomePairBody;
  current: HomeFormState;
  /** Every earlier try sent with this key while this form was open, oldest first. */
  tries: ReadonlyArray<HomeFormTry>;
  key: string | undefined;
  /** `POST /accounts/home-pair`. Throws what the backend answered when it did not save. */
  send: (body: HomePairBody, key: string | undefined) => Promise<HomePairAnswer>;
  refusalOf: (error: unknown) => HomeSaveRefusal;
}

/** The tries after one that landed, as the edits of its rows that each of them sent. */
const triesSince = (
  pair: HomePair,
  opened: HomeFormState,
  later: ReadonlyArray<HomeFormTry>,
): Array<HomeFormTry> => {
  const edits: Array<HomeFormTry> = [];
  for (const { state } of later) {
    const body = homeFormToSave({ pair, opened, current: state, unsettled: edits.length > 0 });
    if (body) {
      edits.push({ pair, body, state });
    }
  }
  return edits;
};

/** Which try landed, by sending each again: the key is used, so only that one is answered. */
async function findLanded(
  input: HomeFormSave,
): Promise<{ at: number; saved: HomePair } | { error: unknown } | null> {
  for (const [at, earlier] of input.tries.entries()) {
    try {
      return { at, saved: (await input.send(earlier.body, input.key)).pair };
    } catch (error) {
      const refusal = input.refusalOf(error);
      if (refusal !== "keyUsed" && refusal !== "invalid") {
        return { error };
      }
    }
  }
  return null;
}

export async function saveHomeForm(input: HomeFormSave): Promise<HomeFormSaved> {
  const { body, current, tries, key, send, refusalOf } = input;
  let landed: { at: number; saved: HomePair };
  try {
    const { pair: saved, replayed } = await send(body, key);
    if (!replayed) {
      return { status: "saved" };
    }
    const at = tries.findIndex((earlier) => sameBody(earlier.body, body));
    if (at < 0) {
      // Saved before this form opened: its rows may have been changed or deleted since.
      return { status: "savedEarlier" };
    }
    if (tries.slice(at).every((later) => sameBody(later.body, body))) {
      return { status: "saved" };
    }
    // Something else was sent after it, and may be saved on top of it.
    landed = { at, saved };
  } catch (error) {
    if (refusalOf(error) !== "keyUsed") {
      return { status: "failed", error };
    }
    const found = await findLanded(input);
    if (!found) {
      return { status: "savedEarlier" };
    }
    if ("error" in found) {
      return { status: "failed", error: found.error };
    }
    landed = found;
  }
  const earlier = tries[landed.at];
  if (!earlier) {
    return { status: "savedEarlier" };
  }
  const pair = pairAfter(earlier.pair, landed.saved);
  if ((pair.mortgage && !current.hasMortgage) || emptiesFigure(pair, earlier.state, current)) {
    // Switched off since it saved: taking a saved mortgage away is its own confirmed action.
    return { status: "savedEarlier" };
  }
  const since = triesSince(pair, earlier.state, tries.slice(landed.at + 1));
  const rest = homeFormToSave({
    pair,
    opened: earlier.state,
    current,
    unsettled: since.length > 0,
  });
  if (!rest) {
    return { status: "saved" };
  }
  const result = await saveHomeForm({
    ...input,
    body: rest,
    tries: since,
    key: key && `${key}:then`,
  });
  // The rows have changed again since they landed, so this form's figures are out of date.
  return result.status === "failed" && refusalOf(result.error) === "changed"
    ? { status: "savedEarlier" }
    : result;
}

const isObject = (raw: unknown): raw is object => typeof raw === "object" && raw !== null;

/** Whether a posted value is a whole form, each field of its own kind. */
export function isHomeFormState(raw: unknown): raw is HomeFormState {
  if (!isObject(raw)) {
    return false;
  }
  const posted = new Map<string, unknown>(Object.entries(raw));
  return Object.entries(newHomeForm()).every(
    ([key, value]) =>
      typeof posted.get(key) === typeof value ||
      ((key === "sharePercent" || key === "mortgageSharePercent") && posted.get(key) === null),
  );
}

/** Whether a posted value is the form's earlier tries. The backend checks each body it is sent. */
export const isHomeFormTries = (raw: unknown): raw is Array<HomeFormTry> =>
  Array.isArray(raw) &&
  raw.every(
    (item: unknown) =>
      isObject(item) &&
      "pair" in item &&
      isObject(item.pair) &&
      "body" in item &&
      isObject(item.body) &&
      "state" in item &&
      isHomeFormState(item.state),
  );

let addKey: string | undefined;

/**
 * The key for adding a home: one until the person is told that a save with it landed, kept when the
 * form is closed, so adding again after a lost answer does not save it twice while the backend
 * remembers the key. In memory only.
 */
export const homeAddKey = (newKey: () => string): string => {
  addKey ??= newKey();
  return addKey;
};

/** The person knows a save with this key landed: the next home added is another one. */
export const homeAddKeyUsed = (key: string | undefined): void => {
  if (key === addKey) {
    addKey = undefined;
  }
};

/**
 * Saving the combined home form when an earlier try may have saved (`settled-save.ts`). Every save
 * goes to one route, `POST /accounts/home-pair`. What has changed since a try that landed is saved
 * on top of it as an edit, with a key made from this one: that edit's answer can be lost too, so it
 * is saved in the same way.
 */
import { homeFormRequest, newHomeForm } from "./home-form.js";
import type { HomeFormState, HomePair, HomePairBody } from "./home-form.js";
import { isWholeForm, rememberedAddKey, saveOnce, settledOnTop } from "./settled-save.js";
import type { SaveOnce, SaveTry, SettledSave } from "./settled-save.js";

/** A save of the home form not known to have landed, with the rows it was sent from. */
export interface HomeFormTry extends SaveTry<HomePairBody, HomeFormState> {
  pair: HomePair;
}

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

interface HomeFormSave extends SaveOnce<HomePairBody, HomeFormTry, HomePair> {
  current: HomeFormState;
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

export async function saveHomeForm(input: HomeFormSave): Promise<SettledSave> {
  const { current, key, refusalOf } = input;
  const landed = await saveOnce(input);
  if (landed.status !== "landed") {
    return landed;
  }
  const { earlier, saved, later } = landed;
  const pair = pairAfter(earlier.pair, saved);
  if ((pair.mortgage && !current.hasMortgage) || emptiesFigure(pair, earlier.state, current)) {
    // Switched off since it saved: taking a saved mortgage away is its own confirmed action.
    return { status: "savedEarlier" };
  }
  const since = triesSince(pair, earlier.state, later);
  const rest = homeFormToSave({
    pair,
    opened: earlier.state,
    current,
    unsettled: since.length > 0,
  });
  if (!rest) {
    return { status: "saved" };
  }
  return settledOnTop(
    await saveHomeForm({ ...input, body: rest, tries: since, key: key && `${key}:then` }),
    refusalOf,
  );
}

/** Whether a posted value is a whole form, each field of its own kind. */
export const isHomeFormState = (raw: unknown): raw is HomeFormState =>
  isWholeForm(raw, newHomeForm(), ["sharePercent", "mortgageSharePercent"]);

const isObject = (raw: unknown): raw is object => typeof raw === "object" && raw !== null;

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

/** The key for adding a home. */
export const homeAddKey = rememberedAddKey();

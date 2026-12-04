import { isDeepStrictEqual } from "node:util";
import { z } from "zod";

/**
 * A raw SQL row did not have the shape its query's schema declares. The message names the query's
 * label and the failing column paths only, never a value: rows hold personal and financial data,
 * and this error reaches logs and Sentry through the exception filter.
 */
export class RowShapeError extends Error {
  override readonly name = "RowShapeError";

  constructor(
    readonly label: string,
    readonly paths: ReadonlyArray<string>,
  ) {
    super(
      `Row shape mismatch in query "${label}"${paths.length > 0 ? `: ${paths.join(", ")}` : ""}`,
    );
  }
}

type RowSchema = z.ZodObject<z.core.$ZodShape, z.core.$ZodObjectConfig>;

/** Any object with every key kept: reads a raw row's own values once its schema accepted it. */
const AnyObject = z.looseObject({});

/**
 * TypeORM's `query()` gives the row array for SELECT and INSERT, and `[rows, affectedCount]` for
 * UPDATE and DELETE (with or without RETURNING). Rows are objects, so a first element that is an
 * array can only be the second shape.
 */
function rowArray(label: string, result: unknown): Array<unknown> {
  if (!Array.isArray(result)) {
    throw new RowShapeError(label, ["(result)"]);
  }
  if (result.length === 2 && Array.isArray(result[0]) && typeof result[1] === "number") {
    return result[0];
  }
  return result;
}

/**
 * Parses the rows of a raw `DataSource.query()` / `EntityManager.query()` result against `schema`,
 * a zod object listing exactly the columns the caller reads, typed as `pg` returns them (int8 and
 * numeric as strings, timestamptz as Date, json parsed).
 *
 * No coercion and no defaults: each parsed row must be deep-equal to the raw row's declared
 * columns, so a valid row reaches the caller exactly as the driver gave it. Columns the schema does
 * not declare are not checked and are dropped. Any mismatch throws {@link RowShapeError}.
 */
export function parseRows<S extends RowSchema>(
  label: string,
  schema: S,
  result: unknown,
): Array<z.output<S>> {
  const declared = Object.keys(schema.shape);
  return rowArray(label, result).map((row, index) => {
    // A row that is not a plain object fails here with an empty issue path, named `[index]`.
    const parsed = schema.safeParse(row);
    if (!parsed.success) {
      const paths = parsed.error.issues.map((issue) =>
        [`[${index}]`, ...issue.path.map(String)].join("."),
      );
      throw new RowShapeError(label, [...new Set(paths)]);
    }
    const raw = new Map(Object.entries(AnyObject.parse(row)));
    const out = new Map(Object.entries(parsed.data));
    const changed = declared.filter(
      (column) => !isDeepStrictEqual(out.get(column), raw.get(column)),
    );
    if (changed.length > 0) {
      throw new RowShapeError(
        label,
        changed.map((column) => `[${index}].${column}`),
      );
    }
    return parsed.data;
  });
}

/**
 * The first row of a query that always returns one (an aggregate, `to_regclass`, a lock probe),
 * parsed as {@link parseRows} does. No row at all throws {@link RowShapeError} with the path `[0]`.
 */
export function parseFirstRow<S extends RowSchema>(
  label: string,
  schema: S,
  result: unknown,
): z.output<S> {
  const [first] = parseRows(label, schema, result);
  if (first === undefined) {
    throw new RowShapeError(label, ["[0]"]);
  }
  return first;
}

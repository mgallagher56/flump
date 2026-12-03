/**
 * The value of the option in `options` that equals `value`, typed as that option's literal, or
 * undefined when none does. Selects and tabs hand back a plain string; this reads it as one of
 * the options they were given, with a check in place of a cast.
 */
export function optionValue<T extends string>(
  options: ReadonlyArray<{ readonly value: T }>,
  value: string,
): T | undefined {
  return options.find((option) => option.value === value)?.value;
}

/** `value` when it is one of `values`, typed as that member; otherwise undefined. */
export function oneOf<T extends string>(values: ReadonlyArray<T>, value: string): T | undefined {
  return values.find((member) => member === value);
}

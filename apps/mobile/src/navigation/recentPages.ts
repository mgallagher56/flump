const MOST_KEPT = 12;

let recent: ReadonlyArray<string> = [];

export const recentPages = (): ReadonlyArray<string> => recent;

export const rememberPage = (path: string): void => {
  recent = [path, ...recent.filter((other) => other !== path)].slice(0, MOST_KEPT);
};

export const forgetPages = (): void => {
  recent = [];
};

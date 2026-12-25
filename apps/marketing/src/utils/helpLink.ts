export const HELP_LINK = { path: "/help", name: "Help" } as const;

export const helpArticlePath = (id: string): string => `${HELP_LINK.path}/${id}`;

export const helpTopicPath = (key: string): string => `${HELP_LINK.path}#${key}`;

export const isHelpPath = (path: string): boolean =>
  path === HELP_LINK.path || /^\/help\/[^/]+$/.test(path);

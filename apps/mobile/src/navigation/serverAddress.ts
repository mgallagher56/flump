export const aiServerAddress = (apiBaseUrl: string | undefined): string | undefined =>
  apiBaseUrl ? `${apiBaseUrl.replace(/\/+$/, "")}/mcp` : undefined;

/** Where an AI app connected through Flump sign-in stands. */
export type McpConnectedAppStatus = "pending" | "approved" | "revoked";

/** One AI app connected through Flump sign-in, as Connect AI shows it. */
export interface McpConnectedApp {
  id: string;
  clientId: string;
  /** The app's name from its metadata, or the host it connects from; null when unknown. */
  clientName: string | null;
  status: McpConnectedAppStatus;
  /** When it first connected. */
  createdAt: string;
  lastUsedAt: string | null;
}

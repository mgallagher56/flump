import { Check, Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from "typeorm";

/**
 * One AI app a person connected through Flump sign-in (OAuth, owner 20 Dec 2026): one row per
 * authorization, that is per user, OAuth client and AuthKit authorization (`sid`). Created on the
 * first verified call, with an `ai_access` consent and an audit event. Revoking sets `revoked_at`:
 * the row stays, so a token of that authorization is refused while AuthKit still thinks it valid.
 * A new authorization (the person connects again in their AI app) is a new row.
 * (AddMcpOAuthConnections1797940000000)
 */
@Entity("mcp_oauth_connections")
@Check("CHK_mcp_oauth_connections_calls", `"total_tool_calls" >= 0`)
@Index("IDX_mcp_oauth_connections_user_created", ["userId", "createdAt"])
@Index("UQ_mcp_oauth_connections_authorization", ["userId", "clientId", "sessionKey"], {
  unique: true,
})
export class McpOAuthConnection {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Column({ name: "user_id" })
  userId: string;

  /** The OAuth client id from the token (`client_id`, else `azp`): a CIMD URL or a DCR id. */
  @Column({ name: "client_id", type: "varchar", length: 512 })
  clientId: string;

  /** A readable name: the host of a CIMD client id, else null. Never self-reported text. */
  @Column({ name: "client_name", type: "varchar", length: 128, nullable: true })
  clientName: string | null;

  /** SHA-256 of the token's `sid` (the AuthKit authorization), so the raw id is never stored. */
  @Column({ name: "session_key", type: "char", length: 64 })
  sessionKey: string;

  /** The scopes granted when the connection was first used. */
  @Column({ type: "simple-array", default: "" })
  scopes: Array<string>;

  @Column({ name: "last_used_at", type: "timestamptz", nullable: true })
  lastUsedAt: Date | null;

  @Column({ name: "total_tool_calls", type: "integer", default: 0 })
  totalToolCalls: number;

  @Column({ name: "revoked_at", type: "timestamptz", nullable: true })
  revokedAt: Date | null;

  /** When the connection was first used. */
  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt: Date;
}

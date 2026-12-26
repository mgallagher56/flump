import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from "typeorm";

/**
 * One AI app a person connected through Flump sign-in (OAuth, owner 20 Dec 2026): one row per
 * authorization, that is per user, OAuth client and AuthKit authorization (`sid`). Created on the
 * first verified call, waiting for approval: it reads nothing until the person approves it in Flump,
 * which records the `ai_access` consent (security review, 21 Dec 2026). Revoking sets `revoked_at`
 * on every row of that app for the person: the rows stay 90 days, so a token of a revoked authorization
 * is refused while AuthKit still thinks it valid; after that such a token could only start a new
 * connection that waits for approval. The `sid` is the id of the consent given to the app,
 * which AuthKit reuses at every sign-in, so a revoke also ends that consent at WorkOS
 * (`authorization_ended_at`): only then is the next sign-in a new authorization, and so a new row
 * that waits for approval, unless approved in it (`signInId`).
 * (AddMcpOAuthConnections1797940000000, ApproveMcpOAuthConnections1797950000000)
 */
@Entity("mcp_oauth_connections")
@Check("CHK_mcp_oauth_connections_calls", `"total_tool_calls" >= 0`)
@Index("IDX_mcp_oauth_connections_user_created", ["userId", "createdAt"])
@Index("UQ_mcp_oauth_connections_sign_in", ["signInId"], { unique: true })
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

  /**
   * A readable name: the `client_name` of a CIMD client's metadata document when its host is on
   * MCP_OAUTH_CLIENT_HOSTS (so the text comes from an app the operator trusts), else the host of
   * the CIMD client id, else null.
   */
  @Column({ name: "client_name", type: "varchar", length: 128, nullable: true })
  clientName: string | null;

  /** SHA-256 of the token's `sid` (the AuthKit authorization), so the raw id is never stored. */
  @Column({ name: "session_key", type: "char", length: 64 })
  sessionKey: string;

  @Column({ name: "sign_in_id", type: "uuid", nullable: true })
  signInId: string | null;

  /** The scopes the first token claimed, kept as a record only: never read for access. */
  @Column({ type: "simple-array", default: "" })
  scopes: Array<string>;

  @Column({ name: "last_used_at", type: "timestamptz", nullable: true })
  lastUsedAt: Date | null;

  @Column({ name: "total_tool_calls", type: "integer", default: 0 })
  totalToolCalls: number;

  /** When the person approved the connection in Flump; null while it waits. */
  @Column({ name: "approved_at", type: "timestamptz", nullable: true })
  approvedAt: Date | null;

  /** Whether the app may propose changes for the person to review. Turned on by the approval. */
  @Column({ name: "allow_proposals", type: "boolean", default: false })
  allowProposals: boolean;

  @Column({ name: "revoked_at", type: "timestamptz", nullable: true })
  revokedAt: Date | null;

  /** When WorkOS confirmed the authorization behind a revoked connection ended; null until then. */
  @Column({ name: "authorization_ended_at", type: "timestamptz", nullable: true })
  authorizationEndedAt: Date | null;

  /** When the connection was first used. */
  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt: Date;

  /** The version an edit is checked against (If-Match). */
  @UpdateDateColumn({ name: "updated_at", type: "timestamptz" })
  updatedAt: Date;
}

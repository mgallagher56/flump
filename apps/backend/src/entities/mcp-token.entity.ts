import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from "typeorm";

// A user's MCP tokens, newest first. (AddUserIdIndexes1794358100000)
@Index("IDX_mcp_tokens_user_created", ["userId", "createdAt"])
@Entity("mcp_tokens")
export class McpToken {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Column({ name: "user_id" })
  userId: string;

  @Column()
  name: string;

  @Column({ name: "token_hash", unique: true })
  tokenHash: string;

  @Column({ name: "token_prefix" })
  tokenPrefix: string;

  // The column default still lists the retired mcp:simulate scope. filterKnownScopes drops it at
  // read time, so no migration is needed.
  @Column({ type: "simple-array", default: "mcp:read:anonymized,mcp:simulate" })
  scopes: Array<string>;

  @Column({ name: "anonymize_institutions", default: true })
  anonymizeInstitutions: boolean;

  @Column({ name: "expires_at", type: "timestamptz", nullable: true })
  expiresAt: Date | null;

  @Column({ name: "last_used_at", type: "timestamptz", nullable: true })
  lastUsedAt: Date | null;

  @Column({ name: "total_tool_calls", default: 0 })
  totalToolCalls: number;

  @Column({ name: "revoked_at", type: "timestamptz", nullable: true })
  revokedAt: Date | null;

  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt: Date;
}

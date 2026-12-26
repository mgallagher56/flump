import { CreateDateColumn, Entity, PrimaryColumn } from "typeorm";

@Entity("mcp_sign_in_people")
export class McpSignInPerson {
  @PrimaryColumn({ type: "uuid" })
  id: string;

  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt: Date;
}

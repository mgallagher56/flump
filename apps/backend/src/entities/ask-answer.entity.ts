import type { AskQuestionId, AskSavedAnswer } from "@flump/api-contract";
import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from "typeorm";

/**
 * A saved AI answer (in-app AI questions): the model's text and slot ids for one question and one
 * set of figures, never a figure itself. `figures_hash` is a SHA-256 of the rounded figures the
 * model was sent, so the same figures get the same answer again at no cost. Deleted when the person
 * turns AI answers off, by a financial reset and with the account.
 */
@Entity("ask_answers")
@Index("IDX_ask_answers_user_question_hash", ["userId", "questionId", "figuresHash"], {
  unique: true,
})
export class AskAnswer {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Column({ name: "user_id" })
  userId: string;

  /** A preset question id (ASK_QUESTION_IDS), not a key into another table. */
  @Column({ name: "question", type: "varchar", length: 32 })
  questionId: AskQuestionId;

  @Column({ name: "figures_hash", type: "char", length: 64 })
  figuresHash: string;

  @Column({ type: "jsonb" })
  answer: AskSavedAnswer;

  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt: Date;
}

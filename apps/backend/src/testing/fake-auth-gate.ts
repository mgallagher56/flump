import type { AuthGate, AuthGateAnswers, AuthGateQuestions } from "../auth/auth-gate";

/**
 * An in-memory AuthGate for unit tests: `erased` and `members` are sets of user ids, `agreed` the
 * users who have agreed to the terms in force ("everyone" by default). `asked` records every call,
 * so a test can see which questions were put. A question not asked is answered false, as the real
 * gate answers.
 */
export function fakeAuthGate(
  options: {
    erased?: Iterable<string>;
    members?: Iterable<string>;
    agreed?: Iterable<string> | "everyone";
  } = {},
): AuthGate & {
  erased: Set<string>;
  members: Set<string>;
  agreed: Set<string> | "everyone";
  asked: Array<{ userId: string; ask: AuthGateQuestions }>;
} {
  const erased = new Set(options.erased ?? []);
  const members = new Set(options.members ?? []);
  const initial = options.agreed ?? "everyone";
  const agreed = initial === "everyone" ? "everyone" : new Set(initial);
  const asked: Array<{ userId: string; ask: AuthGateQuestions }> = [];
  return {
    erased,
    members,
    agreed,
    asked,
    answer: async (userId: string, ask: AuthGateQuestions): Promise<AuthGateAnswers> => {
      asked.push({ userId, ask: { ...ask } });
      return {
        erased: ask.erased && erased.has(userId),
        member: ask.member && members.has(userId),
        termsAgreed: ask.terms && (agreed === "everyone" || agreed.has(userId)),
      };
    },
  };
}

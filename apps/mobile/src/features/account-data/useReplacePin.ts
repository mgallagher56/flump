import { useState } from "react";
import type { AppLock } from "../../auth/deviceLock";
import { signInAgainProblem, useSignInAgain } from "./useSignInAgain";

export function useReplacePin(lock: AppLock | undefined) {
  const { pending, signInAgain } = useSignInAgain();
  const [problem, setProblem] = useState<string | null>(null);
  async function replacePin() {
    setProblem(null);
    await lock?.replacePin(async () => {
      const result = await signInAgain();
      setProblem(result && signInAgainProblem(result));
      return result === "confirmed";
    });
  }
  return { pending, problem, replacePin: () => void replacePin() };
}

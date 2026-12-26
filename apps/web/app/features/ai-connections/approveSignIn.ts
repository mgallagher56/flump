export const SIGN_IN_MARK_FIELD = "signIn";
export const SIGN_IN_ANSWER_FIELD = "answer";

export function appHost(clientId: string): string | null {
  if (!URL.canParse(clientId)) {
    return null;
  }
  const { protocol, hostname } = new URL(clientId);
  return protocol === "https:" && hostname ? hostname : null;
}

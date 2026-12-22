/** Best-effort server guess so SSR output matches a phone's first client render. */
export function isMobileRequest(request: Request): boolean {
  const clientHint = request.headers.get("sec-ch-ua-mobile");
  return clientHint !== null
    ? clientHint === "?1"
    : /Mobi|Android|iPhone|iPod/i.test(request.headers.get("user-agent") ?? "");
}

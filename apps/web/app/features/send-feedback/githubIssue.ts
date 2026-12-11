import type { FeedbackKind } from "@flump/api-contract";

/** Where the owner files issues. He opens the link signed in; Flump holds no GitHub token. */
export const GITHUB_NEW_ISSUE_URL = "https://github.com/mgallagher56/flump/issues/new";

/** The kind as the inbox and the issue title name it. */
export const FEEDBACK_KIND_LABEL: Record<FeedbackKind, string> = {
  bug: "Bug",
  problem: "Problem",
  idea: "Idea",
};

/** The longest title the link prefills, in characters, before the kind prefix. */
const TITLE_MAX = 80;

/**
 * GitHub answers 414 to very long addresses. The link is kept under this length by shortening
 * the body; the owner can finish it on GitHub.
 */
export const GITHUB_ISSUE_LINK_MAX = 7500;

const ELLIPSIS = "…";

function linkFor(title: string, body: string): string {
  const query = new URLSearchParams({ title, body });
  return `${GITHUB_NEW_ISSUE_URL}?${query.toString()}`;
}

/**
 * A prefilled "new issue" link from a note's kind and the owner's own public summary only (owner,
 * 11 Dec 2026): never the sender's words, email, id, source page or app version, since the
 * repository may be public. The title is the kind and the summary's first line (cut to 80
 * characters); the body is the summary.
 */
export function githubIssueLink(kind: FeedbackKind, summary: string): string {
  const text = summary.trim();
  const firstLine = text.split(/\r?\n/, 1)[0]?.trim() ?? "";
  const shortLine =
    firstLine.length > TITLE_MAX
      ? `${firstLine.slice(0, TITLE_MAX).trimEnd()}${ELLIPSIS}`
      : firstLine;
  const title = shortLine
    ? `${FEEDBACK_KIND_LABEL[kind]}: ${shortLine}`
    : FEEDBACK_KIND_LABEL[kind];

  let body = text;
  let link = linkFor(title, body);
  // Characters outside ASCII take up to 9 bytes each once encoded, so trim in steps until it fits.
  while (link.length > GITHUB_ISSUE_LINK_MAX && body.length > 0) {
    const over = link.length - GITHUB_ISSUE_LINK_MAX;
    const cut = Math.max(1, Math.ceil(over / 9));
    body = body.slice(0, Math.max(0, body.length - ELLIPSIS.length - cut)).trimEnd();
    body = body ? `${body}${ELLIPSIS}` : "";
    link = linkFor(title, body);
  }
  return link;
}

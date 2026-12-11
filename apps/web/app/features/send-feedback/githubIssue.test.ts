// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { GITHUB_ISSUE_LINK_MAX, GITHUB_NEW_ISSUE_URL, githubIssueLink } from "./githubIssue";

const params = (link: string) => new URL(link).searchParams;

describe("githubIssueLink", () => {
  it("opens the repository's new issue page with the kind and the owner's summary prefilled", () => {
    const link = githubIssueLink("bug", "The budget page does not load\nIt spins for ever.");
    expect(link.startsWith(`${GITHUB_NEW_ISSUE_URL}?`)).toBe(true);
    expect(GITHUB_NEW_ISSUE_URL).toBe("https://github.com/mgallagher56/flump/issues/new");
    expect(params(link).get("title")).toBe("Bug: The budget page does not load");
    expect(params(link).get("body")).toBe("The budget page does not load\nIt spins for ever.");
  });

  it("carries only the title and body: no sender, source or version", () => {
    const link = githubIssueLink("idea", "Add a dark chart");
    expect([...params(link).keys()]).toEqual(["title", "body"]);
  });

  it("cuts a first line over 80 characters with an ellipsis", () => {
    const line = "a".repeat(81);
    expect(params(githubIssueLink("problem", line)).get("title")).toBe(
      `Problem: ${"a".repeat(80)}…`,
    );
    // Exactly 80 is kept whole.
    expect(params(githubIssueLink("problem", "b".repeat(80))).get("title")).toBe(
      `Problem: ${"b".repeat(80)}`,
    );
  });

  it("uses the kind alone when the summary is blank, and skips leading blank lines", () => {
    expect(params(githubIssueLink("idea", "   ")).get("title")).toBe("Idea");
    expect(params(githubIssueLink("idea", "\n\nSecond line")).get("title")).toBe(
      "Idea: Second line",
    );
  });

  it("keeps the link under the length GitHub accepts by shortening the body", () => {
    // 4,000 characters that each encode to 9 bytes (a three-byte character): far over the limit.
    const summary = "€".repeat(4000);
    const link = githubIssueLink("bug", summary);
    expect(link.length).toBeLessThanOrEqual(GITHUB_ISSUE_LINK_MAX);
    const body = params(link).get("body") ?? "";
    expect(body.endsWith("…")).toBe(true);
    expect(body.length).toBeGreaterThan(100);
  });

  it("leaves a short summary whole", () => {
    expect(params(githubIssueLink("bug", "x".repeat(500))).get("body")).toBe("x".repeat(500));
  });
});

import { PROJECTION_NOTICE, PROJECTION_NOTICE_SHORT } from "@flump/finance-engine";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import {
  PROJECTION_NOTICE_MORE_LABEL,
  PROJECTION_NOTICE_REST,
  PROJECTION_NOTICE_SHORT_TEXT,
  PROJECTION_NOTICE_TEXT,
  ProjectionNotice,
} from "./ProjectionNotice";
import { projectionNoticeChevron, projectionNoticeToggle } from "./ProjectionNotice.styles";

const icons = () => screen.getByTestId("projection-notice").querySelectorAll("svg").length;

describe("ProjectionNotice", () => {
  it("collapsed: shows the short line and the button, not the rest", () => {
    render(<ProjectionNotice />);
    const notice = screen.getByRole("note", { name: "Guidance, not advice" });
    expect(notice.textContent).toContain(PROJECTION_NOTICE_SHORT);
    expect(notice.textContent).not.toContain("Flump works from the figures");
    const button = screen.getByRole("button", { name: "About these estimates" });
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(PROJECTION_NOTICE_TEXT).toMatch(/not financial, tax, investment or debt advice/);
    expect(`${PROJECTION_NOTICE_SHORT} ${PROJECTION_NOTICE_REST}`).toBe(PROJECTION_NOTICE_TEXT);
    // The local copy (kept out of the disclaimers chunk for the marketing weight budget) is the
    // canonical wording, word for word, short line included.
    expect(PROJECTION_NOTICE_TEXT).toBe(PROJECTION_NOTICE);
    expect(PROJECTION_NOTICE_SHORT_TEXT).toBe(PROJECTION_NOTICE_SHORT);
  });

  it("pressing the button shows the rest of the text and pressing again hides it", () => {
    render(<ProjectionNotice />);
    const button = screen.getByRole("button", { name: PROJECTION_NOTICE_MORE_LABEL });
    fireEvent.click(button);
    expect(button.getAttribute("aria-expanded")).toBe("true");
    const notice = screen.getByTestId("projection-notice");
    expect(notice.textContent).toContain(PROJECTION_NOTICE_REST);
    const region = document.getElementById(button.getAttribute("aria-controls") ?? "");
    expect(region?.textContent?.trim()).toBe(PROJECTION_NOTICE_REST);
    fireEvent.click(button);
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(notice.textContent).not.toContain(PROJECTION_NOTICE_REST);
  });

  it("reads as a disclosure toggle with a turning chevron, not a link", () => {
    render(<ProjectionNotice />);
    const button = screen.getByRole("button", { name: PROJECTION_NOTICE_MORE_LABEL });
    expect(button.getAttribute("data-variant")).toBeNull();
    expect(button.className).toBe(projectionNoticeToggle());
    const chevron = button.querySelector('[aria-hidden="true"]');
    expect(chevron?.className).toBe(projectionNoticeChevron());
    expect(chevron?.querySelector("svg")).not.toBeNull();
    // The chevron turns while the button says it is open.
    expect(projectionNoticeChevron.raw()["[aria-expanded='true'] > &"]).toEqual({
      transform: "rotate(180deg)",
    });
  });

  it("exposes data-notice so page tests can count it", () => {
    const { container } = render(<ProjectionNotice />);
    expect(container.querySelectorAll('[data-notice="projection"]')).toHaveLength(1);
  });

  it("uses the quiet note style: no fill, no status colour", () => {
    render(<ProjectionNotice />);
    const html = screen.getByTestId("projection-notice").outerHTML;
    expect(html).not.toContain("status.info");
    expect(html).not.toContain("indigo");
    expect(html).toContain("text.secondary");
    expect(html).toContain("border.subtle");
  });

  it("shows a lead sentence in full before the short line, in the same one note", () => {
    const { container } = render(<ProjectionNotice lead="Unverified estimate." />);
    const notes = container.querySelectorAll("[data-notice]");
    expect(notes).toHaveLength(1);
    expect(notes[0]?.textContent).toContain(
      `Unverified estimate. ${PROJECTION_NOTICE_SHORT} ${PROJECTION_NOTICE_MORE_LABEL}`,
    );
    expect(notes[0]?.textContent).not.toContain(PROJECTION_NOTICE_REST);
  });

  it("lets a page supply its own sentence", () => {
    render(<ProjectionNotice>Custom wording</ProjectionNotice>);
    expect(screen.getByTestId("projection-notice").textContent).toBe("Custom wording");
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("draws no icon of its own when the lead beside it has one", () => {
    const { rerender } = render(<ProjectionNotice />);
    const withIcon = icons();
    rerender(<ProjectionNotice icon={false} />);
    expect(icons()).toBe(withIcon - 1);
  });
});

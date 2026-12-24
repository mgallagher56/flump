import { render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { useStayInView } from "./useStayInView";

const Form = ({ isSaving }: { isSaving: boolean }) => {
  const ref = useStayInView<HTMLButtonElement>(isSaving);
  return (
    <button ref={ref} type="button">
      Save
    </button>
  );
};

describe("useStayInView", () => {
  const original = Element.prototype.scrollIntoView;
  afterEach(() => {
    Element.prototype.scrollIntoView = original;
  });

  it("brings the button back into view when the save ends, and never as the page opens", () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    const { rerender } = render(<Form isSaving={false} />);
    rerender(<Form isSaving />);
    expect(scroll).not.toHaveBeenCalled();
    rerender(<Form isSaving={false} />);
    expect(scroll).toHaveBeenCalledExactlyOnceWith({ block: "nearest" });
  });

  it("leaves the page alone when the reader scrolled while the save ran", () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    const { rerender } = render(<Form isSaving={false} />);
    rerender(<Form isSaving />);
    vi.stubGlobal("scrollY", 400);
    rerender(<Form isSaving={false} />);
    expect(scroll).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});

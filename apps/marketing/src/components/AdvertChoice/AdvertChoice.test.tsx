import { ADVERTS } from "@flump/product/adverts";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vite-plus/test";
import { readAdvertAnswer, saveAdvertAnswer } from "../../utils/advertChoice";
import {
  ADVERT_CHOICE_LABEL,
  ADVERT_KEPT,
  ADVERT_NOTHING,
  ADVERT_REFUSED_STATUS,
  AdvertChoice,
} from "./AdvertChoice";

afterEach(() => saveAdvertAnswer(null));

describe("AdvertChoice", () => {
  it("replaces an accepted advert's name with a no, and forgets the no when pressed again", async () => {
    saveAdvertAnswer(ADVERTS[0]);
    render(<AdvertChoice />);
    const button = screen.getByRole("button", { name: ADVERT_CHOICE_LABEL });
    expect(button.getAttribute("aria-pressed")).toBe("false");
    expect(screen.getByText(ADVERT_KEPT)).toBeDefined();

    fireEvent.click(button);
    expect(readAdvertAnswer()).toBe("no");
    expect(button.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByText(ADVERT_REFUSED_STATUS)).toBeDefined();

    fireEvent.click(button);
    expect(readAdvertAnswer()).toBeNull();
    await waitFor(() => expect(document.cookie).toBe(""));
    expect(screen.getByText(ADVERT_NOTHING)).toBeDefined();
  });
});

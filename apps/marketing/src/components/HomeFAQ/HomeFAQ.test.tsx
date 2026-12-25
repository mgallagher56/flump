import { fireEvent, render, screen, within } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import type { GsapKit } from "../../motion/loadGsapKit";
import { faqMoment, HOME_FAQS, HomeFAQ, homeFaqs } from "./HomeFAQ";

/** The HTML element a query found, or a clear failure when it found none. */
function htmlElement(found: EventTarget | null | undefined): HTMLElement {
  if (!(found instanceof HTMLElement)) {
    throw new Error("Expected an HTML element");
  }
  return found;
}

vi.mock("../../motion/useGsapMoment", () => ({ useGsapMoment: vi.fn() }));

const renderFaq = () =>
  render(
    <MemoryRouter>
      <HomeFAQ />
    </MemoryRouter>,
  );

describe("HomeFAQ", () => {
  it("renders FAQs and allows accordion toggling", () => {
    renderFaq();
    const firstButton = screen.getByRole("button", {
      name: /Do I have to connect my bank accounts\?/i,
    });
    expect(firstButton.getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(firstButton);
    expect(firstButton.getAttribute("aria-expanded")).toBe("false");

    const secondButton = screen.getByRole("button", {
      name: /Which UK rules does Flump use\?/i,
    });
    expect(secondButton.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(secondButton);
    expect(secondButton.getAttribute("aria-expanded")).toBe("true");
  });

  it("question toggles are native buttons exposing the expanded state", () => {
    renderFaq();
    const button = screen.getByRole("button", { name: /Is Flump free\?/i });
    expect(button.tagName).toBe("BUTTON");
    expect(button.getAttribute("type")).toBe("button");
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(screen.getByRole("region", { name: /connect my bank accounts/i })).toBeDefined();
  });

  it("leaves the payments fact to the security strip and makes no regulatory claim", () => {
    const { container } = renderFaq();
    expect(screen.queryByRole("button", { name: /move my money/i })).toBeNull();
    expect(container.textContent ?? "").not.toMatch(/only reads|choose to share|US tax rules/i);
    expect(container.textContent ?? "").not.toMatch(/FCA|AISP|regulated by/);
  });

  it("says Flump is free to use, matching the pricing page", () => {
    renderFaq();
    fireEvent.click(screen.getByRole("button", { name: /Is Flump free\?/i }));
    expect(screen.getByText("Yes. Flump is free to use.")).toBeDefined();
    expect(screen.queryByText(/not been announced|free tier|credit card/i)).toBeNull();
  });

  it("does not promise bank connection", () => {
    renderFaq();
    // The bank question is first, so it is open on arrival.
    expect(screen.getByRole("region", { name: /Do I have to connect/ }).textContent).not.toMatch(
      /coming soon|bank connection/i,
    );
  });

  it("names the app's areas, never the retired 'forecast tools' (E16 D5-B, E42)", () => {
    const { container } = renderFaq();
    expect(container.textContent ?? "").toMatch(
      /accounts, budget, income, savings and retirement, and debt and borrowing/,
    );
    expect(container.textContent ?? "").not.toMatch(/forecast|what does flump cover/i);
  });

  it("says what Connect AI does, as launched, and links its page (E42; owner, 24 Dec 2026)", () => {
    renderFaq();
    fireEvent.click(screen.getByRole("button", { name: /AI assistant/i }));
    expect(
      screen.getByText(
        /Connect AI lets Claude, ChatGPT or another AI assistant answer questions from the figures you have saved\./,
      ),
    ).toBeDefined();
    expect(screen.queryByText(/preview|testing|one account at a time/i)).toBeNull();
    expect(screen.getByRole("link", { name: "About Connect AI" }).getAttribute("href")).toBe(
      "/features/ai-connection",
    );
  });
});

describe("HomeFAQ: the band and the answers opening in place (MK9)", () => {
  it("is the canvas band with the anchor the page links to", () => {
    renderFaq();
    const band = screen.getByRole("region", { name: "Frequently asked questions" });
    expect(band.id).toBe("faq");
    expect(band.getAttribute("data-tone-band")).toBe("card");
    expect(band.getAttribute("data-home-section-name")).toBe("Questions");
  });

  it("keeps every answer in the page, in order; only the open one is reachable", () => {
    const { container } = renderFaq();
    const answers = [...container.querySelectorAll("section[id^=faq-answer-]")];
    expect(answers.map((a) => a.id)).toEqual(HOME_FAQS.map((f) => `faq-answer-${f.id}`));
    expect(answers.map((a) => a.hasAttribute("inert"))).toEqual([false, true, true, true, true]);
    expect(answers.map((a) => a.getAttribute("data-open"))).toEqual([
      "true",
      "false",
      "false",
      "false",
      "false",
    ]);
  });

  it("opens one answer at a time, and the keyboard reaches each question in order", () => {
    const { container } = renderFaq();
    const free = screen.getByRole("button", { name: /Is Flump free\?/ });
    fireEvent.click(free);
    const open = [...container.querySelectorAll("section[data-open=true]")].map((a) => a.id);
    expect(open).toEqual(["faq-answer-pricing"]);
    expect(container.querySelector("#faq-answer-bank")?.hasAttribute("inert")).toBe(true);
    expect(free.getAttribute("aria-controls")).toBe("faq-answer-pricing");
    const questions = within(screen.getByRole("list")).getAllByRole("button");
    expect(questions.map((b) => b.id)).toEqual(HOME_FAQS.map((f) => `faq-question-${f.id}`));
  });
});

const fakeKit = () => {
  const tl = {
    to: vi.fn(() => tl),
    duration: vi.fn(() => 0.98),
    timeScale: vi.fn(),
    eventCallback: vi.fn(),
  };
  const set = vi.fn();
  const create = vi.fn();
  const kit = { gsap: { timeline: vi.fn(() => tl), set }, ScrollTrigger: { create } };
  return { kit: kit as unknown as GsapKit, set, create, tl };
};

describe("HomeFAQ: prototype 10's cascade (MK2)", () => {
  it("unstacks the questions once, in document order, started by scroll and finished by time", () => {
    const { container } = renderFaq();
    // Plain selectors: role queries over the whole band are slow in happy-dom.
    const list = htmlElement(container.querySelector("ul"));
    const { kit, set, create, tl } = fakeKit();
    faqMoment(kit, list);
    const [targets] = set.mock.calls[1] as unknown as [Array<Element>];
    // Compared by identity: a failed deep comparison of DOM nodes prints the whole tree.
    const items = [...list.querySelectorAll(":scope > li")];
    expect(targets.length).toBe(items.length);
    expect(targets.every((target, i) => target === items[i])).toBe(true);
    expect((tl.to.mock.calls[0] as unknown as [Array<Element>])[0]).toBe(targets);
    // The trigger by identity: a deep comparison of a DOM node never finishes in happy-dom.
    const trigger = (create.mock.calls[0] as unknown as [Record<string, unknown>])[0];
    expect(trigger.trigger === list).toBe(true);
    // Played once by its own trigger, which lets itself go then (bandMoments.test.ts covers it).
    expect(trigger.start).toBe("top 85%");
    expect(typeof trigger.onEnter).toBe("function");
    expect(trigger.scrub).toBeUndefined();
  });

  it("does nothing on a list with no items", () => {
    const { kit, set, create } = fakeKit();
    faqMoment(kit, document.createElement("ul"));
    expect(set).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
  });
});

describe("HomeFAQ with no JavaScript", () => {
  it("serves every answer reachable: none inert in the server HTML (MK1)", () => {
    const html = renderToString(
      <MemoryRouter>
        <HomeFAQ />
      </MemoryRouter>,
    );
    expect(html).not.toContain("inert");
    for (const faq of HOME_FAQS) {
      expect(html).toContain(`id="faq-answer-${faq.id}"`);
    }
  });
});

/** One answer's text, rendered on its own. */
function answer(faqs: ReturnType<typeof homeFaqs>, id: string) {
  const { container } = render(<MemoryRouter>{faqs.find((faq) => faq.id === id)?.a}</MemoryRouter>);
  return container.textContent;
}

describe("HomeFAQ pricing and AI answers", () => {
  it("names no price and no paid plan until Flump Plus is open", () => {
    const faqs = homeFaqs({ plusOpen: false, connectAiOpen: true });
    expect(answer(faqs, "pricing")).toBe("Yes. Flump is free to use.");
    expect(answer(faqs, "ai")).toBe(
      "Yes. Connect AI lets Claude, ChatGPT or another AI assistant answer questions from the figures you have saved. About Connect AI",
    );
    expect(HOME_FAQS.find((faq) => faq.id === "pricing")?.a).toBe("Yes. Flump is free to use.");
  });

  it("states the free plan's limits and Plus's prices once Plus is open", () => {
    const faqs = homeFaqs({ plusOpen: true, connectAiOpen: true });
    expect(answer(faqs, "pricing")).toBe(
      "Yes. Flump is free to use, with up to 3 invoices a month and 20 receipts a tax year. Flump Plus costs £4.99 a month or £44.99 a year and has no limit on them.",
    );
    expect(answer(faqs, "ai")).toContain("figures you have saved. It is part of Flump Plus. About");
  });

  it("names the saved plans each plan has, as the pricing page does, once people can save them", () => {
    const open = homeFaqs({ plusOpen: true, connectAiOpen: false, plansOpen: true });
    expect(answer(open, "pricing")).toMatch(
      /has no limit on them\. The free plan also saves one plan and Flump Plus saves up to 100\.$/,
    );
    // With Flump Plus closed nothing is limited.
    const closed = homeFaqs({ plusOpen: false, connectAiOpen: false, plansOpen: true });
    expect(answer(closed, "pricing")).toBe("Yes. Flump is free to use.");
  });

  it("does not tie Connect AI to Plus while Connect AI itself is not open", () => {
    const faqs = homeFaqs({ plusOpen: true, connectAiOpen: false });
    expect(answer(faqs, "ai")).not.toContain("Flump Plus");
  });
});

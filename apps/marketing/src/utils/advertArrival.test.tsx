import { ADVERTS } from "@flump/product/adverts";
import { act, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { carryAdvert, startAdvertArrival } from "./advertArrival";
import { readAdvertAnswer, saveAdvertAnswer } from "./advertChoice";
import { plusSignUpHref } from "./site";
import { watchSignUpPresses } from "./visitCounting";

const [name] = ADVERTS;
const APP = "https://app.example.invalid";
let stop: (() => void) | undefined;

/** Where a press of the link goes, and what its address says once the press is over. */
function press(href: string, type: "click" | "auxclick" = "click") {
  const link = document.createElement("a");
  link.setAttribute("href", href);
  document.body.append(link);
  let went = "";
  link.addEventListener(type, (event) => {
    event.preventDefault();
    went = link.href;
  });
  link.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true }));
  vi.runAllTimers();
  const after = link.getAttribute("href");
  link.remove();
  return { went, after };
}

beforeEach(() => {
  vi.useFakeTimers();
  window.__FLUMP_APP_URL__ = APP;
});

afterEach(() => {
  stop?.();
  stop = undefined;
  saveAdvertAnswer(null);
  vi.useRealTimers();
  vi.unstubAllGlobals();
  delete window.__FLUMP_APP_URL__;
  window.history.replaceState(null, "", "/");
});

describe("carryAdvert", () => {
  it.each([
    [`${APP}/signup`, `${APP}/signup?campaign=${name}`],
    [`${APP}/signup?plan=plus`, `${APP}/signup?plan=plus&campaign=${name}`],
  ])("sends %s on with the advert's name and leaves the link as it was", (href, went) => {
    stop = carryAdvert(name);
    expect(press(href)).toEqual({ went, after: href });
    expect(press(href, "auxclick")).toEqual({ went, after: href });
  });

  it("carries it to the site's own pages, and never to anyone else", () => {
    stop = carryAdvert(name);
    expect(new URL(press("/pricing").went).search).toBe(`?campaign=${name}`);
    expect(press("https://elsewhere.example/").went).toBe("https://elsewhere.example/");
    expect(press("mailto:support@example.invalid").went).toBe("mailto:support@example.invalid");
  });

  it("still lets the press be counted as a sign-up", () => {
    const track = vi.fn();
    Object.assign(window, { umami: { track } });
    const stopCounting = watchSignUpPresses();
    stop = carryAdvert(name);
    expect(press(plusSignUpHref()).went).toContain(`campaign=${name}`);
    expect(track).toHaveBeenCalledWith("sign-up", expect.anything());
    stopCounting();
    Reflect.deleteProperty(window, "umami");
  });

  it.each([name, "no"] as const)("adds nothing once they have answered (%s)", (answer) => {
    stop = carryAdvert(name);
    saveAdvertAnswer(answer);
    expect(press(`${APP}/signup`).went).toBe(`${APP}/signup`);
  });
});

const card = () => screen.queryByRole("region", { name: "Is our marketing working?" });
const arrive = (path = `/?campaign=${name}`) => {
  window.history.replaceState(null, "", path);
  act(() => {
    stop = startAdvertArrival();
  });
};

describe("startAdvertArrival", () => {
  it.each([
    ["Accept", name],
    ["Reject", "no"],
  ])("keeps nothing until %s is pressed, then keeps %j and goes", (button, kept) => {
    const main = document.createElement("main");
    main.id = "main";
    main.tabIndex = -1;
    document.body.append(main);
    arrive();
    expect(readAdvertAnswer()).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: button }));
    expect(readAdvertAnswer()).toBe(kept);
    expect(card()).toBeNull();
    expect(document.activeElement).toBe(main);
    main.remove();
  });

  it("takes a no in a browser that will not store the cookie", () => {
    const cookies = vi.spyOn(document, "cookie", "set").mockImplementation(() => {});
    arrive();
    expect(press(`${APP}/signup`).went).toContain(name);
    fireEvent.click(screen.getByRole("button", { name: "Reject" }));
    expect(card()).toBeNull();
    expect(press(`${APP}/signup`).went).toBe(`${APP}/signup`);
    cookies.mockRestore();
  });

  it("keeps a skip link as the first stop", () => {
    arrive();
    expect(document.querySelector("a, button")?.textContent).toBe("Skip to main content");
  });

  it("goes when they answer on the cookies page instead", () => {
    arrive();
    act(() => saveAdvertAnswer("no"));
    expect(card()).toBeNull();
  });

  it("does not ask somebody who has answered", () => {
    saveAdvertAnswer("no");
    arrive();
    expect(card()).toBeNull();
  });

  it.each([
    ["no advert", "/", {}],
    ["a name that is not ours", "/?campaign=somebody", {}],
    ["Global Privacy Control", `/?campaign=${name}`, { globalPrivacyControl: true }],
    ["Do Not Track", `/?campaign=${name}`, { doNotTrack: "1" }],
  ])("does nothing with %s", (_why, path, signals) => {
    vi.stubGlobal("navigator", signals);
    arrive(path);
    expect(card()).toBeNull();
    expect(press(`${APP}/signup`).went).toBe(`${APP}/signup`);
  });
});

import { ADVERTS } from "@flump/product/adverts";
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { AskAboutAdvert, carryAdvert, startAdvertArrival } from "./advertArrival";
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
    window.umami = { track };
    const stopCounting = watchSignUpPresses();
    stop = carryAdvert(name);
    expect(press(plusSignUpHref()).went).toContain(`campaign=${name}`);
    expect(track).toHaveBeenCalledWith("sign-up", expect.anything());
    stopCounting();
    delete window.umami;
  });

  it.each([name, "no"] as const)("adds nothing once they have answered (%s)", (answer) => {
    stop = carryAdvert(name);
    saveAdvertAnswer(answer);
    expect(press(`${APP}/signup`).went).toBe(`${APP}/signup`);
  });
});

describe("AskAboutAdvert", () => {
  it.each([
    ["Accept", name],
    ["Reject", "no"],
  ])("keeps nothing until %s is pressed, then keeps %j and goes", (button, kept) => {
    render(<AskAboutAdvert name={name} />);
    expect(readAdvertAnswer()).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: button }));
    expect(readAdvertAnswer()).toBe(kept);
    expect(screen.queryByRole("region")).toBeNull();
  });

  it("does not ask somebody who has answered", () => {
    saveAdvertAnswer("no");
    render(<AskAboutAdvert name={name} />);
    expect(screen.queryByRole("region")).toBeNull();
  });
});

const places = () => document.body.children.length;

describe("startAdvertArrival", () => {
  it.each([
    ["no advert", "/", {}],
    ["a name that is not ours", "/?campaign=somebody", {}],
    ["Global Privacy Control", `/?campaign=${name}`, { globalPrivacyControl: true }],
    ["Do Not Track", `/?campaign=${name}`, { doNotTrack: "1" }],
  ])("does nothing with %s", (_why, path, signals) => {
    window.history.replaceState(null, "", path);
    vi.stubGlobal("navigator", signals);
    const before = places();
    startAdvertArrival();
    expect(places()).toBe(before);
    expect(press(`${APP}/signup`).went).toBe(`${APP}/signup`);
  });
});

import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vite-plus/test";
import { StillMotionProvider } from "../../context/StillMotionContext";
import { HomeMobileApp } from "./HomeMobileApp";

vi.mock("../../utils/url", () => ({ getAppUrl: () => "https://app.example.test" }));

const renderBand = () =>
  render(
    <StillMotionProvider>
      <MemoryRouter>
        <HomeMobileApp />
      </MemoryRouter>
    </StillMotionProvider>,
  );

describe("HomeMobileApp", () => {
  it("is a home stop headed 'Flump on your phone', saying the app is on Android and iOS", () => {
    renderBand();
    const band = screen.getByTestId("home-mobile-app");
    expect(band.getAttribute("data-home-section-name")).toBe("Mobile app");
    const heading = within(band).getByRole("heading", { level: 2, name: "Flump on your phone" });
    expect(band.getAttribute("aria-labelledby")).toBe(heading.id);
    expect(band.textContent).toContain("Android and iOS");
  });

  it("shows the store badges, Join the waitlist and a link to the mobile app page", () => {
    renderBand();
    const band = screen.getByTestId("home-mobile-app");
    expect(within(band).getByRole("list", { name: "App stores" })).toBeDefined();
    const links = within(band).getAllByRole("link");
    expect(links.map((a) => [a.textContent, a.getAttribute("href")])).toEqual([
      ["Join the waitlist", "https://app.example.test/login"],
      ["About the Flump app", "/mobile-app"],
    ]);
  });

  it("shows the app's real Home screen in a phone, with example figures said in its caption", () => {
    renderBand();
    const band = screen.getByTestId("home-mobile-app");
    const figure = within(band).getByRole("figure");
    expect(figure.querySelector("[data-phone-frame] img")).not.toBeNull();
    expect(within(figure).getByText("Shown with example figures.")).toBeDefined();
  });
});

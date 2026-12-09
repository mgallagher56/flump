import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { describe, expect, it } from "vite-plus/test";
import { useNavigateOrLoad } from "./useNavigateOrLoad";

const Go = () => {
  const navigate = useNavigateOrLoad();
  return (
    <button type="button" onClick={() => navigate("/next")}>
      Go
    </button>
  );
};

describe("useNavigateOrLoad", () => {
  it("navigates with the router when there is one", () => {
    render(
      <MemoryRouter initialEntries={["/"]}>
        <Routes>
          <Route path="/" element={<Go />} />
          <Route path="/next" element={<p>Next page</p>} />
        </Routes>
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Go" }));
    expect(screen.getByText("Next page")).toBeTruthy();
  });

  it("renders outside a router without throwing", () => {
    render(<Go />);
    expect(screen.getByRole("button", { name: "Go" })).toBeTruthy();
  });
});

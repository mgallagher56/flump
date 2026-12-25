import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createRoutesStub } from "react-router";
import { expect, it, vi } from "vite-plus/test";
import { LeaveExample } from "./LeaveExample";

// The shared setup swaps the router's Form for its children; this test sends the real one.
vi.unmock("react-router");

const Page = () => (
  <LeaveExample>
    <button type="submit">Leave the example</button>
  </LeaveExample>
);

it("tells the example's page to leave", async () => {
  const sent = vi.fn();
  const Stub = createRoutesStub([
    {
      path: "/",
      Component: Page,
    },
    {
      path: "/example",
      children: [
        {
          index: true,
          action: async ({ request }) => {
            sent(Object.fromEntries(await request.formData()));
            return null;
          },
        },
      ],
    },
  ]);
  render(<Stub />);
  fireEvent.click(screen.getByRole("button"));
  await waitFor(() => expect(sent).toHaveBeenCalledWith({ leave: "1" }));
});

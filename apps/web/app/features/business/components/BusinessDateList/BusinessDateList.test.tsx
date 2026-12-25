import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vite-plus/test";
import { ACME, TODAY } from "../../business.fixtures";
import { BusinessDateList } from "./BusinessDateList";
import type { BusinessDateListProps } from "./BusinessDateList";

it("opens a row, and offers to mark as done only what still has to be done", async () => {
  const onOpen = vi.fn<BusinessDateListProps["onOpen"]>();
  const onDone = vi.fn<BusinessDateListProps["onDone"]>();
  const user = userEvent.setup();
  const [passed, , over] = ACME.dates;
  render(
    <BusinessDateList
      dates={ACME.dates}
      label="Dates"
      today={TODAY}
      onDone={onDone}
      onOpen={onOpen}
    />,
  );
  await user.click(screen.getByRole("button", { name: over.name }));
  expect(onOpen).toHaveBeenCalledExactlyOnceWith(over);
  expect(screen.queryByRole("button", { name: `Mark as done: ${over.name}` })).toBeNull();
  await user.click(screen.getByRole("button", { name: `Mark as done: ${passed.name}` }));
  expect(onDone).toHaveBeenCalledExactlyOnceWith(passed);
});

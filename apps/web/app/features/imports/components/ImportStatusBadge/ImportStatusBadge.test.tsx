import {
  COMMITTED_BATCH,
  DISCARDED_BATCH,
  EXPIRED_BATCH,
  STAGED_BATCH,
} from "@flump/finance-engine/imports-fixtures";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { STATUS_LABEL } from "../../importCopy";
import { ImportStatusBadge } from "./ImportStatusBadge";

describe("ImportStatusBadge", () => {
  it.each([
    [STAGED_BATCH, STATUS_LABEL.staged],
    [COMMITTED_BATCH, STATUS_LABEL.committed],
    [EXPIRED_BATCH, STATUS_LABEL.expired],
    [DISCARDED_BATCH, "Discarded"],
  ])(
    "says where the import has got to, a discarded one apart from an expired one",
    (batch, label) => {
      const { container } = render(<ImportStatusBadge batch={batch} />);
      expect(container.textContent).toBe(label);
    },
  );
});

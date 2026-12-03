import { readFileSync } from "node:fs";
import { join } from "node:path";
import { CONTROL_BORDER_WIDTH } from "./borders";

const WEB = join(__dirname, "../../../../packages/ui/src/primitives");

describe("CONTROL_BORDER_WIDTH", () => {
  it("is 1.5, copied from web's controls", () => {
    expect(CONTROL_BORDER_WIDTH).toBe(1.5);
  });

  it.each([
    "Button/Button.styles.ts",
    "TextInput/TextInput.styles.ts",
    "Select/Select.styles.ts",
    "DatePicker/DatePicker.styles.ts",
  ])("matches web's %s", (file) => {
    expect(readFileSync(join(WEB, file), "utf8")).toContain(
      `borderWidth: "${CONTROL_BORDER_WIDTH}px"`,
    );
  });
});

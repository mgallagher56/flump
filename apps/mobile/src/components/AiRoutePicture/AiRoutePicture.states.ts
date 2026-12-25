import type { AiRoutePictureProps } from "./AiRoutePicture";

export const aiRoutePictureStates = {
  claude: { app: "Claude" },
  another: { app: "your AI app" },
} satisfies Record<string, AiRoutePictureProps>;

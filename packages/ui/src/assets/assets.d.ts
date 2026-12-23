// Asset imports in packages/ui: the orb images, the grain tiles and their stylesheet. The apps
// consume this package as source, so their Vite builds turn each image into a content-hashed URL;
// Vitest and Storybook resolve it to a served path. The apps' own `vite/client` types declare the
// same modules.
declare module "*.webp" {
  const url: string;
  export default url;
}

// Side-effect stylesheet imports (the grain tiles' `grain.css`), bundled by the apps' Vite builds.
declare module "*.css";

// `?no-inline` keeps an image a separate, cached file instead of a base64 string in the script.
declare module "*.webp?no-inline" {
  const url: string;
  export default url;
}

declare module "*.svg" {
  const src: string;
  export default src;
}

declare module "*.png" {
  const src: string;
  export default src;
}

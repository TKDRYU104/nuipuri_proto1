import localFont from "next/font/local";

/**
 * Self-hosted fonts for Fabric canvas + UI. Add files under `public/fonts/` and register here.
 */
export const purikuraInter = localFont({
  src: [
    {
      path: "../../public/fonts/inter-latin-400-normal.woff2",
      weight: "400",
      style: "normal",
    },
    {
      path: "../../public/fonts/inter-latin-700-normal.woff2",
      weight: "700",
      style: "normal",
    },
  ],
  display: "swap",
});

/** Shirokuma Regular（単一ウェイト・OTF）— `public/fonts/Shirokuma Regular.otf` */
export const purikuraShirokuma = localFont({
  src: "../../public/fonts/Shirokuma Regular.otf",
  weight: "400",
  style: "normal",
  display: "swap",
});

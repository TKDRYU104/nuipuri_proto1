/**
 * Layout and asset paths for the plushie purikura prototype.
 *
 * Future extensions:
 * - Replace `STICKER_ASSETS` with a catalog (id, src, defaultScale, category) loaded from CMS or JSON.
 * - Add multiple canvas aspect presets (square / strip) keyed by export size.
 */

/** Fixed artboard size — matches NUIPURI frame PNG (540×855). */
export const CANVAS_WIDTH = 540;
export const CANVAS_HEIGHT = 855;

/** PNG export multiplier (1 = 540×855; 2 would be 1080×1710). */
export const EXPORT_MULTIPLIER = 1;

/** Long edge (px) when downsampling an uploaded image for palette extraction. */
export const PALETTE_SAMPLE_MAX_LONG_EDGE = 128;

/** Border thickness for procedural “suggested color” frames (px), scaled for 540px artboard. */
export const PROCEDURAL_FRAME_BORDER_WIDTH = 29;

/** Decorative frame PNGs (under `public/`). */
export const FRAME_ASSETS = [
  {
    id: "nuipuri-design",
    label: "NUIPURI 枠",
    src: "/purikura/frames/nuipuri-frame.png",
  },
] as const;

/** Simple sticker bitmaps (under `public/`). */
export const STICKER_ASSETS = [
  { id: "sticker-1", label: "ハート", src: "/purikura/stickers/sticker-1.png" },
  { id: "sticker-2", label: "星", src: "/purikura/stickers/sticker-2.png" },
] as const;

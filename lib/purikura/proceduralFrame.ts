/**
 * Procedural RGBA frame (border only) as a PNG data URL for Fabric `fromURL`.
 * Browser-only (uses Canvas 2D).
 */

import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  PROCEDURAL_FRAME_BORDER_WIDTH,
} from "@/lib/purikura/constants";

function parseHex(hex: string): { r: number; g: number; b: number } {
  const h = hex.trim().replace(/^#/, "");
  if (h.length === 3) {
    return {
      r: parseInt(h[0] + h[0], 16),
      g: parseInt(h[1] + h[1], 16),
      b: parseInt(h[2] + h[2], 16),
    };
  }
  if (h.length === 6) {
    return {
      r: parseInt(h.slice(0, 2), 16),
      g: parseInt(h.slice(2, 4), 16),
      b: parseInt(h.slice(4, 6), 16),
    };
  }
  throw new Error(`Invalid hex color: ${hex}`);
}

/**
 * Returns a PNG data URL (transparent center, opaque border) matching the artboard size.
 */
export function buildBorderFrameDataUrl(
  hex: string,
  borderWidth: number = PROCEDURAL_FRAME_BORDER_WIDTH,
): string {
  const { r, g, b } = parseHex(hex);
  const w = CANVAS_WIDTH;
  const h = CANVAS_HEIGHT;
  const bw = Math.max(1, Math.min(borderWidth, Math.floor(Math.min(w, h) / 4)));

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("2D context unavailable");
  }

  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = `rgb(${r},${g},${b})`;
  ctx.fillRect(0, 0, w, bw);
  ctx.fillRect(0, h - bw, w, bw);
  ctx.fillRect(0, 0, bw, h);
  ctx.fillRect(w - bw, 0, bw, h);

  return canvas.toDataURL("image/png");
}

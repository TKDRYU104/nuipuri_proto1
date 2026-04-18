/**
 * Dominant-color extraction for frame suggestions (no ML, no network).
 */

import { PALETTE_SAMPLE_MAX_LONG_EDGE } from "@/lib/purikura/constants";
import type { SuggestedSwatch } from "@/lib/purikura/types";

const MAX_CHIPS = 4;

const BIN_LEVEL = 8;
const BIN_STEP = 256 / BIN_LEVEL;

function rgbToHex(r: number, g: number, b: number): string {
  const to = (n: number) => n.toString(16).padStart(2, "0");
  return `#${to(r)}${to(g)}${to(b)}`;
}

function binChannel(c: number): number {
  return Math.min(BIN_LEVEL - 1, Math.floor(c / BIN_STEP));
}

/** Max channel minus min channel (0–255 scale saturation proxy). */
function saturation(r: number, g: number, b: number): number {
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  return mx - mn;
}

function isSkippedPixel(r: number, g: number, b: number): boolean {
  const sum = r + g + b;
  if (sum > 235 * 3) return true;
  if (saturation(r, g, b) < 28) return true;
  return false;
}

function binKey(r: number, g: number, b: number): string {
  const br = binChannel(r);
  const bg = binChannel(g);
  const bb = binChannel(b);
  return `${br},${bg},${bb}`;
}

function binCenterToRgb(key: string): { r: number; g: number; b: number } {
  const [br, bg, bb] = key.split(",").map(Number);
  return {
    r: Math.round((br + 0.5) * BIN_STEP - 1),
    g: Math.round((bg + 0.5) * BIN_STEP - 1),
    b: Math.round((bb + 0.5) * BIN_STEP - 1),
  };
}

/** Softer color for frames: pull toward mid gray slightly and clamp. */
function softenForFrame(r: number, g: number, b: number): { r: number; g: number; b: number } {
  const mix = 0.22;
  const t = 245;
  const blend = (c: number) => Math.round(c * (1 - mix) + t * mix);
  const clamp = (c: number) => Math.max(0, Math.min(255, c));
  return {
    r: clamp(blend(r)),
    g: clamp(blend(g)),
    b: clamp(blend(b)),
  };
}

async function decodeToBitmap(file: File): Promise<ImageBitmap | null> {
  try {
    return await createImageBitmap(file);
  } catch {
    return null;
  }
}

async function decodeViaImageUrl(file: File): Promise<HTMLImageElement | null> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    return img;
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Extracts a small list of suggested swatches from an image file (client-only).
 */
export async function extractDominantSwatches(
  file: File,
  maxSwatches = MAX_CHIPS,
): Promise<SuggestedSwatch[]> {
  if (typeof document === "undefined") {
    return [];
  }

  const bitmap: ImageBitmap | null = await decodeToBitmap(file);
  let source: CanvasImageSource | null = bitmap;

  if (!source) {
    const img = await decodeViaImageUrl(file);
    source = img;
  }
  if (!source) {
    return [];
  }

  const iw =
    source instanceof HTMLImageElement ? source.naturalWidth : source.width;
  const ih =
    source instanceof HTMLImageElement ? source.naturalHeight : source.height;
  if (iw < 2 || ih < 2) {
    if (bitmap) bitmap.close();
    return [];
  }

  const scale = PALETTE_SAMPLE_MAX_LONG_EDGE / Math.max(iw, ih);
  const tw = Math.max(2, Math.round(iw * scale));
  const th = Math.max(2, Math.round(ih * scale));

  const canvas = document.createElement("canvas");
  canvas.width = tw;
  canvas.height = th;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    if (bitmap) bitmap.close();
    return [];
  }

  ctx.drawImage(source, 0, 0, tw, th);
  if (bitmap) bitmap.close();

  const { data } = ctx.getImageData(0, 0, tw, th);
  const votes = new Map<string, number>();

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const a = data[i + 3];
    if (a < 8) continue;
    if (isSkippedPixel(r, g, b)) continue;
    const key = binKey(r, g, b);
    votes.set(key, (votes.get(key) ?? 0) + 1);
  }

  const sorted = [...votes.entries()].sort((a, b) => b[1] - a[1]);
  const colors: { r: number; g: number; b: number }[] = [];
  const seenHex = new Set<string>();

  for (const [key] of sorted) {
    if (colors.length >= maxSwatches) break;
    const { r, g, b } = binCenterToRgb(key);
    const hx = rgbToHex(r, g, b);
    if (seenHex.has(hx)) continue;
    seenHex.add(hx);
    colors.push({ r, g, b });
  }

  const swatches: SuggestedSwatch[] = colors.map((c) => ({
    hex: rgbToHex(c.r, c.g, c.b),
    label: "写真から",
  }));

  if (colors.length > 0 && swatches.length < maxSwatches) {
    const pick = colors[0];
    const soft = softenForFrame(pick.r, pick.g, pick.b);
    const softHex = rgbToHex(soft.r, soft.g, soft.b);
    if (!seenHex.has(softHex)) {
      swatches.push({ hex: softHex, label: "やわらかめ" });
    }
  }

  return swatches.slice(0, maxSwatches);
}

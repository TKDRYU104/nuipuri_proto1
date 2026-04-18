"use client";

/**
 * Client-only: WASM background removal for AI sticker pipeline.
 * First call may download ONNX weights; use `preloadStickerMatteModel` early.
 */

import { preload, removeBackground } from "@imgly/background-removal";

export async function preloadStickerMatteModel(): Promise<void> {
  await preload();
}

export async function matteStickerFromOpaqueImage(
  image: Blob | File,
): Promise<Blob> {
  return removeBackground(image);
}

/**
 * Purikura editor — shared types (UI-agnostic).
 *
 * Future: add `StickerDefinition` categories, brush presets, pressure curves for Pencil.
 */

import type { TextStyleOptions } from "@/lib/purikura/textStyle";

/** Primary interaction mode for the canvas surface. */
export type EditorTool = "select" | "draw" | "text";

/** One suggested color from palette extraction (for frame chips). */
export type SuggestedSwatch = {
  hex: string;
  label?: string;
};

/** JPEG reference for multimodal sticker generation (no data URL prefix). */
export type BackgroundReferencePayload = {
  mimeType: "image/jpeg";
  dataBase64: string;
};

/** Imperative API exposed to React via ref (keeps Fabric instances out of React state). */
export type FabricEditorHandle = {
  setBackgroundFromFile: (file: File) => Promise<void>;
  setFrameFromUrl: (url: string) => Promise<void>;
  setTool: (tool: EditorTool) => void;
  setBrush: (color: string, width: number) => void;
  addText: (options?: Partial<TextStyleOptions>) => void;
  /** Applies style to the active `IText` if any. Returns whether an object was updated. */
  applyTextStyleToSelection: (options: Partial<TextStyleOptions>) => boolean;
  addStickerFromUrl: (url: string) => Promise<void>;
  /** Snapshot of current background photo for API reference (null if none). */
  getBackgroundReferencePayload: () => Promise<BackgroundReferencePayload | null>;
  exportPng: () => string;
  dispose: () => void;
};

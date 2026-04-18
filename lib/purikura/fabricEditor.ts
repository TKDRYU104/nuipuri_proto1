/**
 * Fabric.js canvas orchestration — keep UI components dumb and call this module only.
 *
 * Future extensions (see inline sections below):
 * - Freehand / Apple Pencil: map `pointerType === 'pen'` + `pressure` to brush width in a custom brush
 *   subclassing `BaseBrush`, or wrap `canvas.freeDrawingBrush` assignment in `setTool`.
 * - Eraser / highlighter: swap `PencilBrush` for `EraserBrush` (if added) or destination-out composite paths.
 * - Auto-crop / face alignment: preprocess `File` / `Blob` before `FabricImage.fromURL` (e.g. run detection,
 *   then `cropX` / `cropY` on `FabricImage`, or replace `fitImageContain` with a guided transform).
 * - Stickers as vector packs: `loadSVGFromURL` + `Group` instead of `FabricImage`.
 */

import { Canvas, FabricImage, IText, PencilBrush } from "fabric";

import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  EXPORT_MULTIPLIER,
} from "@/lib/purikura/constants";
import {
  DEFAULT_TEXT_STYLE,
  type TextStyleOptions,
} from "@/lib/purikura/textStyle";
import type {
  BackgroundReferencePayload,
  EditorTool,
  FabricEditorHandle,
} from "@/lib/purikura/types";

function textStylePatch(
  options: Partial<TextStyleOptions>,
): Partial<TextStyleOptions> {
  const patch: Partial<TextStyleOptions> = {};
  if (options.fontFamily !== undefined) patch.fontFamily = options.fontFamily;
  if (options.fill !== undefined) patch.fill = options.fill;
  if (options.fontSize !== undefined) patch.fontSize = options.fontSize;
  if (options.fontWeight !== undefined) patch.fontWeight = options.fontWeight;
  if (options.fontStyle !== undefined) patch.fontStyle = options.fontStyle;
  if (options.underline !== undefined) patch.underline = options.underline;
  if (options.stroke !== undefined) patch.stroke = options.stroke;
  if (options.strokeWidth !== undefined) patch.strokeWidth = options.strokeWidth;
  return patch;
}

/** WebKit can fail `FabricImage.fromURL` on blob URLs; fall back to a plain Image. */
function loadHtmlImageFromUrl(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () =>
      reject(new Error("Failed to load image from object URL"));
    el.src = url;
  });
}

async function fabricImageFromObjectUrl(url: string): Promise<FabricImage> {
  try {
    return await FabricImage.fromURL(url, {});
  } catch {
    const htmlImg = await loadHtmlImageFromUrl(url);
    return new FabricImage(htmlImg);
  }
}

function fitImageContain(
  img: FabricImage,
  boxW: number,
  boxH: number,
): void {
  const iw = img.width ?? 1;
  const ih = img.height ?? 1;
  const scale = Math.min(boxW / iw, boxH / ih);
  img.set({
    scaleX: scale,
    scaleY: scale,
    left: boxW / 2,
    top: boxH / 2,
    originX: "center",
    originY: "center",
  });
}

function fitImageCover(
  img: FabricImage,
  boxW: number,
  boxH: number,
): void {
  const iw = img.width ?? 1;
  const ih = img.height ?? 1;
  const scale = Math.max(boxW / iw, boxH / ih);
  img.set({
    scaleX: scale,
    scaleY: scale,
    left: boxW / 2,
    top: boxH / 2,
    originX: "center",
    originY: "center",
  });
}

function isPencilBrush(
  brush: Canvas["freeDrawingBrush"],
): brush is PencilBrush {
  return brush instanceof PencilBrush;
}

export function createFabricEditor(
  element: HTMLCanvasElement,
): FabricEditorHandle {
  let disposed = false;
  let bgObjectUrl: string | null = null;
  let frameObject: FabricImage | null = null;

  const canvas = new Canvas(element, {
    width: CANVAS_WIDTH,
    height: CANVAS_HEIGHT,
    backgroundColor: "#fafafa",
    preserveObjectStacking: true,
  });

  const pencil = new PencilBrush(canvas);
  pencil.color = "#111827";
  pencil.width = 4;
  canvas.freeDrawingBrush = pencil;

  const ensureFrameOnTop = () => {
    if (frameObject) {
      canvas.bringObjectToFront(frameObject);
    }
  };

  canvas.on("path:created", () => {
    ensureFrameOnTop();
    canvas.requestRenderAll();
  });

  const removeFrameObject = () => {
    if (frameObject) {
      canvas.remove(frameObject);
      frameObject = null;
    }
  };

  const handle: FabricEditorHandle = {
    async setBackgroundFromFile(file: File) {
      /**
       * Future: run auto-crop / normalization on `file` here before creating an object URL.
       */
      if (bgObjectUrl) {
        URL.revokeObjectURL(bgObjectUrl);
        bgObjectUrl = null;
      }
      bgObjectUrl = URL.createObjectURL(file);
      const img = await fabricImageFromObjectUrl(bgObjectUrl);
      fitImageContain(img, CANVAS_WIDTH, CANVAS_HEIGHT);
      canvas.backgroundImage = img;
      canvas.requestRenderAll();
    },

    async setFrameFromUrl(url: string) {
      removeFrameObject();
      const loadOpts = url.startsWith("data:")
        ? {}
        : { crossOrigin: "anonymous" as const };
      const img = await FabricImage.fromURL(url, loadOpts);
      fitImageCover(img, CANVAS_WIDTH, CANVAS_HEIGHT);
      img.set({
        selectable: false,
        evented: false,
        hasControls: false,
        hasBorders: false,
        lockMovementX: true,
        lockMovementY: true,
        lockScalingX: true,
        lockScalingY: true,
        lockRotation: true,
      });
      frameObject = img;
      canvas.add(img);
      ensureFrameOnTop();
      canvas.requestRenderAll();
    },

    setTool(tool: EditorTool) {
      /**
       * Future: branch for `eraser`, `pan`, or stylus-only modes; adjust `canvas.selection` / hit tests.
       */
      if (tool === "draw") {
        canvas.isDrawingMode = true;
        canvas.selection = false;
        canvas.discardActiveObject();
        canvas.requestRenderAll();
        return;
      }
      canvas.isDrawingMode = false;
      canvas.selection = true;
      if (tool === "text") {
        // Text placement is driven by the "add text" button; canvas stays selectable.
      }
      canvas.requestRenderAll();
    },

    setBrush(color: string, width: number) {
      const brush = canvas.freeDrawingBrush;
      if (isPencilBrush(brush)) {
        brush.color = color;
        brush.width = width;
      }
    },

    addText(options?: Partial<TextStyleOptions>) {
      const o = { ...DEFAULT_TEXT_STYLE, ...options };
      const text = new IText("テキスト", {
        left: CANVAS_WIDTH / 2,
        top: CANVAS_HEIGHT * 0.72,
        originX: "center",
        originY: "center",
        fontSize: o.fontSize,
        fill: o.fill,
        fontFamily: o.fontFamily,
        fontWeight: o.fontWeight,
        fontStyle: o.fontStyle,
        underline: o.underline,
        stroke: o.stroke,
        strokeWidth: o.strokeWidth,
      });
      canvas.add(text);
      canvas.setActiveObject(text);
      text.enterEditing();
      text.selectAll();
      ensureFrameOnTop();
      canvas.requestRenderAll();
    },

    applyTextStyleToSelection(options: Partial<TextStyleOptions>) {
      const target = canvas.getActiveObject();
      if (!target || !(target instanceof IText)) {
        return false;
      }
      const patch = textStylePatch(options);
      if (Object.keys(patch).length === 0) {
        return true;
      }
      target.set(patch);
      target.setCoords();
      canvas.requestRenderAll();
      return true;
    },

    async addStickerFromUrl(url: string) {
      const loadOpts = url.startsWith("data:") || url.startsWith("blob:")
        ? {}
        : { crossOrigin: "anonymous" as const };
      const img = await FabricImage.fromURL(url, loadOpts);
      const target = Math.min(CANVAS_WIDTH, CANVAS_HEIGHT) * 0.18;
      const iw = img.width ?? 1;
      const scale = target / iw;
      img.set({
        left: CANVAS_WIDTH / 2 + (Math.random() * 40 - 20),
        top: CANVAS_HEIGHT / 2 + (Math.random() * 40 - 20),
        originX: "center",
        originY: "center",
        scaleX: scale,
        scaleY: scale,
      });
      canvas.add(img);
      canvas.setActiveObject(img);
      ensureFrameOnTop();
      canvas.requestRenderAll();
    },

    async getBackgroundReferencePayload(): Promise<BackgroundReferencePayload | null> {
      const bg = canvas.backgroundImage;
      if (!bg || !(bg instanceof FabricImage)) {
        return null;
      }
      const el = bg.getElement() as CanvasImageSource & {
        naturalWidth?: number;
        naturalHeight?: number;
      };
      const nw = "naturalWidth" in el ? el.naturalWidth : (el as HTMLCanvasElement).width;
      const nh = "naturalHeight" in el ? el.naturalHeight : (el as HTMLCanvasElement).height;
      if (!nw || !nh || nw < 2 || nh < 2) {
        return null;
      }
      const maxEdge = 512;
      const scale = Math.min(1, maxEdge / Math.max(nw, nh));
      const tw = Math.max(2, Math.round(nw * scale));
      const th = Math.max(2, Math.round(nh * scale));
      const tmp = document.createElement("canvas");
      tmp.width = tw;
      tmp.height = th;
      const ctx = tmp.getContext("2d");
      if (!ctx) return null;
      ctx.drawImage(el, 0, 0, tw, th);
      const dataUrl = tmp.toDataURL("image/jpeg", 0.82);
      const comma = dataUrl.indexOf(",");
      if (comma < 0) return null;
      return {
        mimeType: "image/jpeg",
        dataBase64: dataUrl.slice(comma + 1),
      };
    },

    exportPng() {
      return canvas.toDataURL({
        format: "png",
        multiplier: EXPORT_MULTIPLIER,
      });
    },

    dispose() {
      if (disposed) return;
      disposed = true;
      canvas.dispose();
      if (bgObjectUrl) {
        URL.revokeObjectURL(bgObjectUrl);
        bgObjectUrl = null;
      }
      frameObject = null;
    },
  };

  return handle;
}

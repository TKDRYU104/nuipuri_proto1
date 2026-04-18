"use client";

/**
 * Mounts the Fabric canvas and exposes an imperative editor API.
 *
 * Future (iPad / Pencil-first):
 * - Increase hit slop for tool buttons in `ControlPanel`, and consider `touch-action: none` on the wrapper.
 * - Optional: forward pointer raw events to `fabricEditor` for custom stylus pipelines.
 */

import {
  forwardRef,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
} from "react";

import { FRAME_ASSETS } from "@/lib/purikura/constants";
import { createFabricEditor } from "@/lib/purikura/fabricEditor";
import type { FabricEditorHandle } from "@/lib/purikura/types";

export const FabricCanvasHost = forwardRef<FabricEditorHandle>(
  function FabricCanvasHost(_, ref) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const editorRef = useRef<FabricEditorHandle | null>(null);

    useLayoutEffect(() => {
      const el = canvasRef.current;
      if (!el) return;
      const editor = createFabricEditor(el);
      editorRef.current = editor;
      void editor.setFrameFromUrl(FRAME_ASSETS[0].src);
      return () => {
        editor.dispose();
        editorRef.current = null;
      };
    }, []);

    useImperativeHandle(ref, () => ({
      setBackgroundFromFile: (file) =>
        editorRef.current?.setBackgroundFromFile(file) ?? Promise.resolve(),
      setFrameFromUrl: (url) =>
        editorRef.current?.setFrameFromUrl(url) ?? Promise.resolve(),
      setTool: (tool) => editorRef.current?.setTool(tool),
      setBrush: (color, width) => editorRef.current?.setBrush(color, width),
      addText: (options) => editorRef.current?.addText(options),
      applyTextStyleToSelection: (options) =>
        editorRef.current?.applyTextStyleToSelection(options) ?? false,
      addStickerFromUrl: (url) =>
        editorRef.current?.addStickerFromUrl(url) ?? Promise.resolve(),
      getBackgroundReferencePayload: () =>
        editorRef.current?.getBackgroundReferencePayload() ??
        Promise.resolve(null),
      exportPng: () => editorRef.current?.exportPng() ?? "",
      dispose: () => editorRef.current?.dispose(),
    }));

    return (
      <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto rounded-lg border border-zinc-200 bg-zinc-100 p-4">
        <canvas
          ref={canvasRef}
          className="h-auto max-w-full shadow-sm"
        />
      </div>
    );
  },
);

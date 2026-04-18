"use client";

/**
 * Multi-step shell: photo → frame → draw → stickers → text → finish.
 * Fabric stays mounted once for state.
 */

import { useRef, useState } from "react";

import { ControlPanel } from "@/components/purikura/ControlPanel";
import { FabricCanvasHost } from "@/components/purikura/FabricCanvasHost";
import {
  PURIKURA_FLOW_STEPS,
  flowStepAtIndex,
  flowStepNavLabel,
  isDecoCanvasStep,
} from "@/lib/purikura/flowSteps";
import type { FabricEditorHandle } from "@/lib/purikura/types";

export function PurikuraEditor() {
  const editorRef = useRef<FabricEditorHandle | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const step = flowStepAtIndex(stepIndex);
  const isPhoto = step === "photo";
  const isDeco = isDecoCanvasStep(step);
  const isFinish = step === "finish";

  const goBack = () => setStepIndex((i) => Math.max(0, i - 1));
  const goNext = () =>
    setStepIndex((i) => Math.min(PURIKURA_FLOW_STEPS.length - 1, i + 1));

  return (
    <div className="mx-auto flex h-full min-h-0 w-full max-w-6xl flex-1 flex-col gap-3 p-4 md:gap-4 md:p-6">
      <nav
        className="flex shrink-0 flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-200 bg-white px-3 py-2.5 shadow-sm"
        aria-label="編集ステップ"
      >
        <button
          type="button"
          disabled={stepIndex === 0}
          onClick={goBack}
          className="rounded-md border border-zinc-300 bg-zinc-50 px-3 py-1.5 text-sm font-medium text-zinc-800 hover:bg-zinc-100 disabled:pointer-events-none disabled:opacity-40"
        >
          戻る
        </button>
        <ol className="flex flex-1 flex-wrap items-center justify-center gap-1.5 sm:gap-2">
          {PURIKURA_FLOW_STEPS.map((id, i) => {
            const active = i === stepIndex;
            const done = i < stepIndex;
            return (
              <li key={id}>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-medium sm:px-2.5 sm:py-1 sm:text-xs ${
                    active
                      ? "bg-zinc-900 text-white"
                      : done
                        ? "bg-zinc-200 text-zinc-700"
                        : "bg-zinc-100 text-zinc-500"
                  }`}
                >
                  {i + 1}.{flowStepNavLabel(id)}
                </span>
              </li>
            );
          })}
        </ol>
        <button
          type="button"
          disabled={stepIndex >= PURIKURA_FLOW_STEPS.length - 1}
          onClick={goNext}
          className="rounded-md border border-zinc-900 bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-zinc-800 disabled:pointer-events-none disabled:opacity-40"
        >
          次へ
        </button>
      </nav>

      <div
        className={`flex min-h-0 flex-1 gap-4 ${
          isPhoto
            ? "flex-col"
            : isDeco
              ? "flex-col md:flex-row md:gap-6"
              : "flex-col"
        }`}
      >
        <aside
          className={`w-full shrink-0 md:max-w-xs ${
            isFinish ? "order-2" : ""
          } ${isDeco ? "md:w-72" : ""}`}
        >
          <ControlPanel editorRef={editorRef} flowStep={step} />
        </aside>
        <main
          className={`flex min-h-0 min-w-0 flex-1 flex-col ${
            isFinish ? "order-1 min-h-[min(55vh,560px)]" : ""
          } ${
            isPhoto
              ? "max-h-[min(42vh,420px)] min-h-[200px] md:max-h-[min(45vh,480px)]"
              : ""
          } ${isDeco ? "min-h-[min(70vh,720px)]" : ""}`}
        >
          <FabricCanvasHost ref={editorRef} />
        </main>
      </div>
    </div>
  );
}

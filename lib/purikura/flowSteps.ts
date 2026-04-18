/** Wizard steps for purikura-style editing (client-only state). */

export const PURIKURA_FLOW_STEPS = [
  "photo",
  "frame",
  "draw",
  "stickers",
  "text",
  "finish",
] as const;

export type PurikuraFlowStep = (typeof PURIKURA_FLOW_STEPS)[number];

export const PURIKURA_FLOW_LABELS: Record<
  PurikuraFlowStep,
  { title: string; blurb: string }
> = {
  photo: {
    title: "写真",
    blurb: "背景写真を選び、おすすめの枠色を試せます。",
  },
  frame: {
    title: "枠",
    blurb: "背景の差し替えと枠の種類を決めます。",
  },
  draw: {
    title: "ペン",
    blurb: "選択ツールと手描きでなぞります。",
  },
  stickers: {
    title: "シール",
    blurb: "AI ステッカーとプリセットを貼れます。",
  },
  text: {
    title: "文字",
    blurb: "フォント・色・縁取りでテキストを載せます。",
  },
  finish: {
    title: "仕上げ",
    blurb: "プレビューを確認して PNG で保存します。",
  },
};

export function flowStepAtIndex(index: number): PurikuraFlowStep {
  const i = Math.max(0, Math.min(PURIKURA_FLOW_STEPS.length - 1, index));
  return PURIKURA_FLOW_STEPS[i]!;
}

/** Layout: main canvas column like the old single "decorate" step. */
export function isDecoCanvasStep(step: PurikuraFlowStep): boolean {
  return (
    step === "frame" ||
    step === "draw" ||
    step === "stickers" ||
    step === "text"
  );
}

/** Short label for the top step nav chips. */
export function flowStepNavLabel(id: PurikuraFlowStep): string {
  switch (id) {
    case "photo":
      return "写真";
    case "frame":
      return "枠";
    case "draw":
      return "ペン";
    case "stickers":
      return "シール";
    case "text":
      return "文字";
    case "finish":
      return "仕上げ";
  }
}

import { purikuraInter, purikuraShirokuma } from "@/lib/purikura/localFonts";

/** Options Fabric `IText` accepts for styling (subset used by the editor). */
export type TextStyleOptions = {
  fontFamily: string;
  fill: string;
  fontSize: number;
  fontWeight: string;
  fontStyle: "normal" | "italic";
  underline: boolean;
  /** Outline color (`strokeWidth === 0` means no visible stroke). */
  stroke: string;
  strokeWidth: number;
};

export const DEFAULT_TEXT_STYLE: TextStyleOptions = {
  fontFamily: "system-ui, -apple-system, sans-serif",
  fill: "#111827",
  fontSize: 22,
  fontWeight: "600",
  fontStyle: "normal",
  underline: false,
  stroke: "#ffffff",
  strokeWidth: 0,
};

export type TextFontPreset = {
  id: string;
  label: string;
  fontFamily: string;
};

export const TEXT_FONT_PRESETS: readonly TextFontPreset[] = [
  {
    id: "system",
    label: "システム",
    fontFamily: "system-ui, -apple-system, sans-serif",
  },
  {
    id: "inter-local",
    label: "Inter（同梱）",
    fontFamily: purikuraInter.style.fontFamily,
  },
  {
    id: "shirokuma",
    label: "しろくま",
    fontFamily: purikuraShirokuma.style.fontFamily,
  },
];

/** Common outline colors for sticker-style text. */
export const TEXT_STROKE_PRESETS = [
  "#ffffff",
  "#111827",
  "#000000",
  "#f472b6",
  "#38bdf8",
] as const;

export const TEXT_FILL_PRESETS = [
  "#111827",
  "#ffffff",
  "#f472b6",
  "#a855f7",
  "#38bdf8",
  "#34d399",
  "#fbbf24",
  "#fb923c",
  "#ef4444",
] as const;

export function findTextFontPreset(id: string): TextFontPreset | undefined {
  return TEXT_FONT_PRESETS.find((p) => p.id === id);
}

/**
 * Bold: 600 on system stack; 700 for Inter (has woff2 700).
 * Shirokuma is a single Regular face — bold uses 700 (often synthetic on canvas).
 */
export function resolveTextFontWeight(
  fontPresetId: string,
  bold: boolean,
): string {
  if (!bold) return "400";
  if (fontPresetId === "system") return "600";
  return "700";
}

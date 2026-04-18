"use client";

/**
 * Left rail controls — no direct `fabric` imports; talks to the editor only via ref.
 *
 * Future: sticker grid from `STICKER_ASSETS`, layers panel, undo stack, template presets.
 */

import Image from "next/image";
import {
  useCallback,
  useEffect,
  useState,
  type ChangeEvent,
  type RefObject,
} from "react";

import {
  FRAME_ASSETS,
  STICKER_ASSETS,
} from "@/lib/purikura/constants";
import { extractDominantSwatches } from "@/lib/purikura/extractPalette";
import { buildBorderFrameDataUrl } from "@/lib/purikura/proceduralFrame";
import {
  matteStickerFromOpaqueImage,
  preloadStickerMatteModel,
} from "@/lib/purikura/stickerMatte";
import { STICKER_PROMPT_MAX_LENGTH } from "@/lib/stickers/constants";
import {
  PURIKURA_FLOW_LABELS,
  type PurikuraFlowStep,
} from "@/lib/purikura/flowSteps";
import {
  DEFAULT_TEXT_STYLE,
  findTextFontPreset,
  resolveTextFontWeight,
  TEXT_FILL_PRESETS,
  TEXT_FONT_PRESETS,
  TEXT_STROKE_PRESETS,
  type TextStyleOptions,
} from "@/lib/purikura/textStyle";
import type {
  EditorTool,
  FabricEditorHandle,
  SuggestedSwatch,
} from "@/lib/purikura/types";

type ControlPanelProps = {
  editorRef: RefObject<FabricEditorHandle | null>;
  flowStep: PurikuraFlowStep;
};

/**
 * Visible native file control inside `<label>` — most reliable on iPad Safari
 * (transparent overlays / `opacity:0` can still ignore taps on some iOS versions).
 */
function PhotoFileTrigger({
  onChange,
  label,
  ariaLabel,
}: {
  onChange: (e: ChangeEvent<HTMLInputElement>) => void;
  label: string;
  ariaLabel: string;
}) {
  return (
    <label className="block cursor-pointer rounded-md border border-zinc-300 bg-white p-3 hover:bg-zinc-50">
      <span className="mb-2 block text-left text-sm font-medium text-zinc-800">
        {label}
      </span>
      <input
        type="file"
        accept="image/*"
        aria-label={ariaLabel}
        className="min-h-12 w-full max-w-full cursor-pointer text-sm file:mr-3 file:cursor-pointer file:rounded-md file:border-0 file:bg-zinc-200 file:px-3 file:py-2 file:text-sm file:text-zinc-800 hover:file:bg-zinc-300"
        onChange={onChange}
      />
    </label>
  );
}

function base64ToBlob(base64: string, mimeType: string): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

export function ControlPanel({ editorRef, flowStep }: ControlPanelProps) {
  const [tool, setToolState] = useState<EditorTool>("select");
  const [brushColor, setBrushColor] = useState("#111827");
  const [brushWidth, setBrushWidth] = useState(4);
  const [frameId, setFrameId] = useState<(typeof FRAME_ASSETS)[number]["id"]>(
    FRAME_ASSETS[0].id,
  );
  const [suggestedSwatches, setSuggestedSwatches] = useState<SuggestedSwatch[]>(
    [],
  );
  const [suggestLoading, setSuggestLoading] = useState(false);
  /** Background file load failed (e.g. iOS Safari decode quirks). */
  const [photoLoadError, setPhotoLoadError] = useState<string | null>(null);
  /** When set, the canvas frame was applied from a suggestion chip (not a preset PNG). */
  const [appliedSuggestionHex, setAppliedSuggestionHex] = useState<
    string | null
  >(null);

  const [aiPrompt, setAiPrompt] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiMatting, setAiMatting] = useState(false);
  const [aiStubMessage, setAiStubMessage] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiPreviewUrl, setAiPreviewUrl] = useState<string | null>(null);
  const [useReferencePhoto, setUseReferencePhoto] = useState(false);

  const [textFontPresetId, setTextFontPresetId] = useState(
    TEXT_FONT_PRESETS[0].id,
  );
  const [textFill, setTextFill] = useState(DEFAULT_TEXT_STYLE.fill);
  const [textFontSize, setTextFontSize] = useState(DEFAULT_TEXT_STYLE.fontSize);
  const [textBold, setTextBold] = useState(true);
  const [textItalic, setTextItalic] = useState(false);
  const [textUnderline, setTextUnderline] = useState(false);
  const [textStrokeEnabled, setTextStrokeEnabled] = useState(false);
  const [textStrokeColor, setTextStrokeColor] = useState(
    DEFAULT_TEXT_STYLE.stroke,
  );
  const [textStrokeWidth, setTextStrokeWidth] = useState(3);
  const [textApplyHint, setTextApplyHint] = useState<string | null>(null);

  const buildTextStyleOptions = useCallback((): Partial<TextStyleOptions> => {
    const preset =
      findTextFontPreset(textFontPresetId) ?? TEXT_FONT_PRESETS[0];
    return {
      fontFamily: preset.fontFamily,
      fill: textFill,
      fontSize: textFontSize,
      fontWeight: resolveTextFontWeight(textFontPresetId, textBold),
      fontStyle: textItalic ? "italic" : "normal",
      underline: textUnderline,
      stroke: textStrokeColor,
      strokeWidth: textStrokeEnabled
        ? Math.max(1, Math.min(8, textStrokeWidth))
        : 0,
    };
  }, [
    textFontPresetId,
    textFill,
    textFontSize,
    textBold,
    textItalic,
    textUnderline,
    textStrokeEnabled,
    textStrokeColor,
    textStrokeWidth,
  ]);

  useEffect(() => {
    void preloadStickerMatteModel().catch(() => {
      /* first generate will load weights if preload failed */
    });
  }, []);

  useEffect(() => {
    return () => {
      if (aiPreviewUrl) URL.revokeObjectURL(aiPreviewUrl);
    };
  }, [aiPreviewUrl]);

  const applyTool = useCallback(
    (next: EditorTool) => {
      setToolState(next);
      editorRef.current?.setTool(next);
      editorRef.current?.setBrush(brushColor, brushWidth);
    },
    [brushColor, brushWidth, editorRef],
  );

  const onFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    setSuggestLoading(true);
    setSuggestedSwatches([]);
    setPhotoLoadError(null);
    try {
      try {
        await editorRef.current?.setBackgroundFromFile(file);
      } catch (err) {
        console.error("setBackgroundFromFile", err);
        setPhotoLoadError(
          "画像を読み込めませんでした。もう一度選び直すか、別の画像をお試しください。",
        );
      }
      try {
        const swatches = await extractDominantSwatches(file);
        setSuggestedSwatches(swatches);
      } catch (err) {
        console.error("extractDominantSwatches", err);
      }
    } finally {
      setSuggestLoading(false);
      input.value = "";
    }
  };

  const onFrameChange = (id: (typeof FRAME_ASSETS)[number]["id"]) => {
    setFrameId(id);
    setAppliedSuggestionHex(null);
    const src = FRAME_ASSETS.find((f) => f.id === id)?.src;
    if (src) void editorRef.current?.setFrameFromUrl(src);
  };

  const applySuggestedFrame = (hex: string) => {
    const dataUrl = buildBorderFrameDataUrl(hex);
    setAppliedSuggestionHex(hex);
    void editorRef.current?.setFrameFromUrl(dataUrl);
  };

  const onExport = () => {
    const dataUrl = editorRef.current?.exportPng();
    if (!dataUrl) return;
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = `nuipuri-${Date.now()}.png`;
    a.click();
  };

  const onGenerateAiSticker = async () => {
    const prompt = aiPrompt.trim();
    if (!prompt) {
      setAiError("プロンプトを入力してください。");
      return;
    }
    setAiError(null);
    setAiStubMessage(null);
    setAiLoading(true);
    try {
      let referenceImage:
        | { mimeType: string; dataBase64: string }
        | undefined;
      if (useReferencePhoto) {
        const ref =
          await editorRef.current?.getBackgroundReferencePayload();
        if (!ref) {
          setAiError("先に写真をアップロードするか、参照のチェックを外してください。");
          return;
        }
        referenceImage = {
          mimeType: ref.mimeType,
          dataBase64: ref.dataBase64,
        };
      }

      const res = await fetch("/api/stickers/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt, referenceImage }),
      });
      const data = (await res.json()) as {
        error?: string;
        imageBase64?: string;
        mimeType?: string;
        stub?: boolean;
        message?: string;
      };
      if (!res.ok) {
        setAiError(data.error ?? "生成に失敗しました。");
        return;
      }
      if (!data.imageBase64 || !data.mimeType) {
        setAiError("サーバーから画像を受け取れませんでした。");
        return;
      }
      if (data.stub && data.message) {
        setAiStubMessage(data.message);
      } else {
        setAiStubMessage(null);
      }

      const opaqueBlob = base64ToBlob(data.imageBase64, data.mimeType);
      setAiLoading(false);
      setAiMatting(true);
      try {
        const matted = await matteStickerFromOpaqueImage(opaqueBlob);
        setAiPreviewUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return URL.createObjectURL(matted);
        });
      } catch {
        setAiError("背景除去に失敗しました。別の画像で試してください。");
      } finally {
        setAiMatting(false);
      }
    } catch {
      setAiError("通信エラーが発生しました。");
    } finally {
      setAiLoading(false);
    }
  };

  const onPlaceAiPreview = async () => {
    if (!aiPreviewUrl) return;
    applyTool("select");
    await editorRef.current?.addStickerFromUrl(aiPreviewUrl);
  };

  return (
    <div className="flex flex-col gap-6 text-sm text-zinc-800">
      <header>
        <h1 className="text-lg font-semibold tracking-tight text-zinc-900">
          ぬいプリ（試作）
        </h1>
        <p className="mt-1 text-xs font-medium text-zinc-700">
          {PURIKURA_FLOW_LABELS[flowStep].title}
        </p>
        <p className="mt-1 text-xs leading-relaxed text-zinc-500">
          {PURIKURA_FLOW_LABELS[flowStep].blurb}
        </p>
      </header>

      {flowStep === "photo" && (
      <section className="flex flex-col gap-2">
        <span className="text-xs font-medium uppercase tracking-wide text-zinc-500">
          写真
        </span>
        <PhotoFileTrigger
          onChange={onFileChange}
          label="端末から画像を選ぶ"
          ariaLabel="端末から画像を選ぶ"
        />
        {photoLoadError && (
          <p className="text-xs text-red-600" role="alert">
            {photoLoadError}
          </p>
        )}
      </section>
      )}

      {flowStep === "photo" && (
      <section className="flex flex-col gap-2">
        <span className="text-xs font-medium uppercase tracking-wide text-zinc-500">
          おすすめ枠色
        </span>
        {suggestLoading ? (
          <p className="text-xs text-zinc-500">写真から色を拾っています…</p>
        ) : suggestedSwatches.length === 0 ? (
          <p className="text-xs text-zinc-500">
            画像を選ぶと、ここに枠の色候補が出ます。
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {suggestedSwatches.map((s) => (
              <button
                key={s.hex}
                type="button"
                title={`${s.label ?? "候補"} ${s.hex}`}
                aria-label={`${s.label ?? "候補"} ${s.hex}`}
                className="h-10 w-10 shrink-0 rounded-full border-2 border-zinc-300 shadow-sm ring-offset-2 hover:ring-2 hover:ring-zinc-400 focus:outline-none focus:ring-2 focus:ring-zinc-900"
                style={{ backgroundColor: s.hex }}
                onClick={() => applySuggestedFrame(s.hex)}
              />
            ))}
          </div>
        )}
      </section>
      )}

      {flowStep === "frame" && (
      <section className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <span className="text-xs font-medium uppercase tracking-wide text-zinc-500">
            背景写真
          </span>
          <PhotoFileTrigger
            onChange={onFileChange}
            label="画像を差し替える"
            ariaLabel="背景写真を差し替える"
          />
          {photoLoadError && (
            <p className="text-xs text-red-600" role="alert">
              {photoLoadError}
            </p>
          )}
        </div>
        <div className="flex flex-col gap-2">
          <span className="text-xs font-medium uppercase tracking-wide text-zinc-500">
            枠
          </span>
          <select
            className="rounded-md border border-zinc-300 bg-white px-3 py-2"
            value={frameId}
            onChange={(e) =>
              onFrameChange(
                e.target.value as (typeof FRAME_ASSETS)[number]["id"],
              )
            }
          >
            {FRAME_ASSETS.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </select>
          {appliedSuggestionHex && (
            <p className="text-xs text-zinc-600">
              サジェスト枠適用中（{appliedSuggestionHex}）。プリセット枠に切り替えると元の枠画像に戻ります。
            </p>
          )}
        </div>
      </section>
      )}

      {flowStep === "draw" && (
      <section className="flex flex-col gap-2">
        <span className="text-xs font-medium uppercase tracking-wide text-zinc-500">
          ツール
        </span>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={`rounded-md border px-3 py-1.5 ${
              tool === "select"
                ? "border-zinc-900 bg-zinc-900 text-white"
                : "border-zinc-300 bg-white hover:bg-zinc-50"
            }`}
            onClick={() => applyTool("select")}
          >
            選択
          </button>
          <button
            type="button"
            className={`rounded-md border px-3 py-1.5 ${
              tool === "draw"
                ? "border-zinc-900 bg-zinc-900 text-white"
                : "border-zinc-300 bg-white hover:bg-zinc-50"
            }`}
            onClick={() => applyTool("draw")}
          >
            描画
          </button>
        </div>
        {tool === "draw" && (
          <div className="mt-2 flex flex-col gap-2 rounded-md border border-zinc-200 bg-zinc-50 p-3">
            <label className="flex items-center justify-between gap-2 text-xs">
              <span>色</span>
              <input
                type="color"
                value={brushColor}
                onChange={(e) => {
                  const v = e.target.value;
                  setBrushColor(v);
                  editorRef.current?.setBrush(v, brushWidth);
                }}
              />
            </label>
            <label className="flex flex-col gap-1 text-xs">
              <span>太さ ({brushWidth}px)</span>
              <input
                type="range"
                min={1}
                max={48}
                value={brushWidth}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setBrushWidth(v);
                  editorRef.current?.setBrush(brushColor, v);
                }}
              />
            </label>
          </div>
        )}
      </section>
      )}

      {flowStep === "text" && (
      <section className="flex flex-col gap-3">
        <span className="text-xs font-medium uppercase tracking-wide text-zinc-500">
          テキスト
        </span>
        <label className="flex flex-col gap-1 text-xs">
          <span>フォント（public/fonts の同梱フォント）</span>
          <select
            className="rounded-md border border-zinc-300 bg-white px-2 py-1.5 text-sm"
            value={textFontPresetId}
            onChange={(e) => setTextFontPresetId(e.target.value)}
          >
            {TEXT_FONT_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
        <div className="flex flex-col gap-1 text-xs">
          <span>色</span>
          <div className="flex flex-wrap gap-1.5">
            {TEXT_FILL_PRESETS.map((hex) => (
              <button
                key={hex}
                type="button"
                title={hex}
                className={`h-7 w-7 shrink-0 rounded border-2 shadow-sm ${
                  textFill === hex
                    ? "border-zinc-900 ring-2 ring-zinc-400"
                    : "border-zinc-300"
                }`}
                style={{ backgroundColor: hex }}
                onClick={() => setTextFill(hex)}
              />
            ))}
          </div>
          <label className="mt-1 flex items-center gap-2">
            <span className="shrink-0">その他</span>
            <input
              type="color"
              value={textFill}
              onChange={(e) => setTextFill(e.target.value)}
              className="h-8 w-14 cursor-pointer rounded border border-zinc-300 bg-white"
            />
          </label>
        </div>
        <label className="flex flex-col gap-1 text-xs">
          <span>サイズ ({textFontSize}px)</span>
          <input
            type="range"
            min={12}
            max={72}
            value={textFontSize}
            onChange={(e) => setTextFontSize(Number(e.target.value))}
          />
        </label>
        <div className="flex flex-wrap gap-3 text-xs">
          <label className="flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              checked={textBold}
              onChange={(e) => setTextBold(e.target.checked)}
            />
            太字
          </label>
          <label className="flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              checked={textItalic}
              onChange={(e) => setTextItalic(e.target.checked)}
            />
            斜体
          </label>
          <label className="flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              checked={textUnderline}
              onChange={(e) => setTextUnderline(e.target.checked)}
            />
            下線
          </label>
        </div>
        <div className="flex flex-col gap-2 border-t border-zinc-200 pt-2 text-xs">
          <label className="flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              checked={textStrokeEnabled}
              onChange={(e) => setTextStrokeEnabled(e.target.checked)}
            />
            縁取り
          </label>
          {textStrokeEnabled && (
            <>
              <span>縁の色</span>
              <div className="flex flex-wrap gap-1.5">
                {TEXT_STROKE_PRESETS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    title={hex}
                    className={`h-7 w-7 shrink-0 rounded border-2 shadow-sm ${
                      textStrokeColor === hex
                        ? "border-zinc-900 ring-2 ring-zinc-400"
                        : "border-zinc-300"
                    }`}
                    style={{ backgroundColor: hex }}
                    onClick={() => setTextStrokeColor(hex)}
                  />
                ))}
              </div>
              <label className="flex items-center gap-2">
                <span className="shrink-0">その他</span>
                <input
                  type="color"
                  value={textStrokeColor}
                  onChange={(e) => setTextStrokeColor(e.target.value)}
                  className="h-8 w-14 cursor-pointer rounded border border-zinc-300 bg-white"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span>縁の太さ ({Math.max(1, Math.min(8, textStrokeWidth))}px)</span>
                <input
                  type="range"
                  min={1}
                  max={8}
                  value={textStrokeWidth}
                  onChange={(e) => setTextStrokeWidth(Number(e.target.value))}
                />
              </label>
            </>
          )}
        </div>
        <div className="flex flex-col gap-2">
          <button
            type="button"
            className="rounded-md border border-zinc-300 bg-white px-3 py-2 text-left text-sm hover:bg-zinc-50"
            onClick={() => {
              applyTool("select");
              editorRef.current?.addText(buildTextStyleOptions());
            }}
          >
            テキストを追加
          </button>
          <button
            type="button"
            className="rounded-md border border-zinc-300 bg-white px-3 py-2 text-left text-sm hover:bg-zinc-50"
            onClick={() => {
              const ok =
                editorRef.current?.applyTextStyleToSelection(
                  buildTextStyleOptions(),
                ) ?? false;
              if (!ok) {
                setTextApplyHint("キャンバスでテキストを選択してください。");
                window.setTimeout(() => setTextApplyHint(null), 3200);
              } else {
                setTextApplyHint(null);
              }
            }}
          >
            選択中のテキストに反映
          </button>
          {textApplyHint && (
            <p className="text-xs text-amber-800">{textApplyHint}</p>
          )}
        </div>
      </section>
      )}

      {flowStep === "stickers" && (
      <section className="flex flex-col gap-2 rounded-md border border-dashed border-zinc-300 bg-white p-3">
        <span className="text-xs font-medium uppercase tracking-wide text-zinc-500">
          AI ステッカー
        </span>
        <p className="text-xs text-zinc-500">
          テキストから画像を生成し、この端末上で背景を除去してステッカーにします。初回のみ WASM
          の読み込みで時間がかかることがあります。
        </p>
        <label className="flex cursor-pointer items-start gap-2 text-xs">
          <input
            type="checkbox"
            className="mt-0.5"
            checked={useReferencePhoto}
            onChange={(e) => setUseReferencePhoto(e.target.checked)}
          />
          <span>
            参照: 今の写真（背景）を使う
            {useReferencePhoto && (
              <span className="mt-1 block text-amber-800">
                オンにすると、キャンバスの背景写真が生成 API に送信されます。
              </span>
            )}
          </span>
        </label>
        <textarea
          className="min-h-[4rem] rounded-md border border-zinc-300 px-2 py-1.5 text-sm"
          placeholder="例: ピンクの星にリボン"
          maxLength={STICKER_PROMPT_MAX_LENGTH}
          value={aiPrompt}
          onChange={(e) => setAiPrompt(e.target.value)}
        />
        <div className="text-right text-[10px] text-zinc-400">
          {aiPrompt.length}/{STICKER_PROMPT_MAX_LENGTH}
        </div>
        <button
          type="button"
          disabled={aiLoading || aiMatting}
          className="rounded-md border border-zinc-900 bg-zinc-900 px-3 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
          onClick={() => void onGenerateAiSticker()}
        >
          {aiLoading
            ? "生成中…"
            : aiMatting
              ? "切り抜き中…"
              : "生成して切り抜き"}
        </button>
        {aiStubMessage && (
          <p className="rounded-md bg-amber-50 px-2 py-1.5 text-xs text-amber-900">
            {aiStubMessage}
          </p>
        )}
        {aiError && (
          <p className="rounded-md bg-red-50 px-2 py-1.5 text-xs text-red-800">
            {aiError}
          </p>
        )}
        {aiPreviewUrl && (
          <div className="flex flex-col gap-2">
            <span className="text-xs text-zinc-600">プレビュー（透過）</span>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={aiPreviewUrl}
              alt="AI ステッカー preview"
              className="max-h-32 w-auto self-start rounded border border-zinc-200 bg-[repeating-conic-gradient(#e4e4e7_0%_25%,transparent_0%_50%)_50%_/_16px_16px] p-2"
            />
            <button
              type="button"
              className="rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm hover:bg-zinc-50"
              onClick={() => void onPlaceAiPreview()}
            >
              キャンバスに載せる
            </button>
          </div>
        )}
      </section>
      )}

      {flowStep === "stickers" && (
      <section className="flex flex-col gap-2">
        <span className="text-xs font-medium uppercase tracking-wide text-zinc-500">
          ステッカー
        </span>
        <div className="flex gap-2">
          {STICKER_ASSETS.map((s) => (
            <button
              key={s.id}
              type="button"
              title={s.label}
              className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-md border border-zinc-300 bg-white hover:bg-zinc-50"
              onClick={() => {
                applyTool("select");
                void editorRef.current?.addStickerFromUrl(s.src);
              }}
            >
              <Image
                src={s.src}
                alt=""
                width={48}
                height={48}
                className="object-contain"
              />
            </button>
          ))}
        </div>
      </section>
      )}

      {flowStep === "finish" && (
      <section className="flex flex-col gap-3">
        <p className="text-xs text-zinc-600">
          右（上）のプレビューで最終確認し、保存してください。修正する場合は「戻る」で前のステップに戻れます。
        </p>
        <button
          type="button"
          className="w-full rounded-md bg-zinc-900 px-3 py-3 text-base font-semibold text-white shadow-md hover:bg-zinc-800"
          onClick={onExport}
        >
          PNG で書き出し
        </button>
      </section>
      )}
    </div>
  );
}

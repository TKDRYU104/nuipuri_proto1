/**
 * Server-only: call Gemini image generation. Do not import from Client Components.
 */

import { GoogleGenAI } from "@google/genai";

import {
  DEFAULT_GEMINI_IMAGE_MODEL,
  STICKER_PROMPT_MAX_LENGTH,
} from "@/lib/stickers/constants";

export type ReferenceImageInput = {
  mimeType: string;
  dataBase64: string;
};

export function getApiKey(): string | undefined {
  return (
    process.env.GEMINI_API_KEY ?? process.env.GOOGLE_GENERATIVE_AI_API_KEY
  );
}

function getModelId(): string {
  return process.env.GEMINI_IMAGE_MODEL ?? DEFAULT_GEMINI_IMAGE_MODEL;
}

function extractImageFromResponse(response: {
  candidates?: Array<{
    content?: { parts?: Array<{ inlineData?: { data?: string; mimeType?: string } }> };
  }>;
  promptFeedback?: { blockReason?: string; blockReasonMessage?: string };
}): { imageBase64: string; mimeType: string } | null {
  const parts = response.candidates?.[0]?.content?.parts ?? [];
  for (const part of parts) {
    const data = part.inlineData?.data;
    if (data) {
      return {
        imageBase64: data,
        mimeType: part.inlineData?.mimeType ?? "image/png",
      };
    }
  }
  return null;
}

function userFacingGeminiError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (/PERMISSION_DENIED|403|API key/i.test(msg)) {
    return "API キーが無効か、権限がありません。";
  }
  if (/RESOURCE_EXHAUSTED|429|quota/i.test(msg)) {
    return "利用上限に達した可能性があります。しばらく待ってから再試行してください。";
  }
  if (/SAFETY|blocked|block/i.test(msg)) {
    return "安全性の理由で生成できませんでした。プロンプトを変えてください。";
  }
  return "画像の生成に失敗しました。しばらくしてから再度お試しください。";
}

/**
 * Generates a raster sticker image (opaque). Caller applies matting on the client.
 */
export async function generateStickerImageFromGemini(options: {
  prompt: string;
  referenceImage?: ReferenceImageInput;
}): Promise<{ imageBase64: string; mimeType: string }> {
  const apiKey = getApiKey();
  if (!apiKey) {
    throw new Error("MISSING_API_KEY");
  }

  const trimmed = options.prompt.trim();
  if (!trimmed || trimmed.length > STICKER_PROMPT_MAX_LENGTH) {
    throw new Error("INVALID_PROMPT");
  }

  const modelId = getModelId();
  const ai = new GoogleGenAI({ apiKey });

  const stickerSystemHint =
    "Generate a single cute flat sticker graphic, centered, simple bold shapes, " +
    "suitable as a small decorative sticker on a photo. No text unless the user asks. " +
    "Fill the frame with the subject; solid or simple gradient background (it will be removed later).";

  const textPrompt = `${stickerSystemHint}\n\nUser request: ${trimmed}`;

  const parts: Array<{
    text?: string;
    inlineData?: { mimeType: string; data: string };
  }> = [{ text: textPrompt }];

  if (options.referenceImage) {
    parts.push({
      inlineData: {
        mimeType: options.referenceImage.mimeType,
        data: options.referenceImage.dataBase64,
      },
    });
  }

  try {
    const response = await ai.models.generateContent({
      model: modelId,
      contents: [{ role: "user", parts }],
    });

    if (response.promptFeedback?.blockReason) {
      throw new Error(
        `BLOCKED:${response.promptFeedback.blockReasonMessage ?? response.promptFeedback.blockReason}`,
      );
    }

    const extracted = extractImageFromResponse(response);
    if (!extracted) {
      const textOut = response.text;
      throw new Error(
        textOut
          ? `NO_IMAGE:${textOut.slice(0, 200)}`
          : "NO_IMAGE:モデルが画像を返しませんでした。",
      );
    }

    return extracted;
  } catch (e) {
    if (e instanceof Error && e.message === "MISSING_API_KEY") throw e;
    if (e instanceof Error && e.message === "INVALID_PROMPT") throw e;
    throw new Error(userFacingGeminiError(e));
  }
}

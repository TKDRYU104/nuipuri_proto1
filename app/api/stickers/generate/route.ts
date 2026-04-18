import { readFileSync } from "fs";
import { join } from "path";

import { NextResponse } from "next/server";

import {
  REFERENCE_IMAGE_MAX_BYTES,
  STICKER_PROMPT_MAX_LENGTH,
} from "@/lib/stickers/constants";
import {
  generateStickerImageFromGemini,
  getApiKey,
} from "@/lib/stickers/geminiStickerImage";

export const runtime = "nodejs";

type Body = {
  prompt?: string;
  referenceImage?: { mimeType?: string; dataBase64?: string };
};

const ALLOWED_REF_MIME = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

function loadStubStickerBase64(): string {
  const p = join(
    process.cwd(),
    "public/purikura/stickers/sticker-1.png",
  );
  return readFileSync(p).toString("base64");
}

function approxDecodedBase64Length(b64: string): number {
  const len = b64.length;
  const padding = b64.endsWith("==") ? 2 : b64.endsWith("=") ? 1 : 0;
  return Math.floor((len * 3) / 4) - padding;
}

export async function POST(req: Request) {
  let body: Body;
  try {
    body = (await req.json()) as Body;
  } catch {
    return NextResponse.json({ error: "JSON が不正です。" }, { status: 400 });
  }

  const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
  if (!prompt) {
    return NextResponse.json(
      { error: "プロンプトを入力してください。" },
      { status: 400 },
    );
  }
  if (prompt.length > STICKER_PROMPT_MAX_LENGTH) {
    return NextResponse.json(
      {
        error: `プロンプトは ${STICKER_PROMPT_MAX_LENGTH} 文字以内にしてください。`,
      },
      { status: 400 },
    );
  }

  let referenceImage:
    | { mimeType: string; dataBase64: string }
    | undefined;

  if (body.referenceImage != null) {
    const mime = body.referenceImage.mimeType;
    const data = body.referenceImage.dataBase64;
    if (typeof mime !== "string" || typeof data !== "string") {
      return NextResponse.json(
        { error: "参照画像の形式が不正です。" },
        { status: 400 },
      );
    }
    if (!ALLOWED_REF_MIME.has(mime)) {
      return NextResponse.json(
        { error: "参照画像は JPEG / PNG / WebP のみ対応です。" },
        { status: 400 },
      );
    }
    const stripped = data.replace(/^data:[^;]+;base64,/, "");
    if (approxDecodedBase64Length(stripped) > REFERENCE_IMAGE_MAX_BYTES) {
      return NextResponse.json(
        { error: "参照画像が大きすぎます。縮小してから再度お試しください。" },
        { status: 413 },
      );
    }
    referenceImage = { mimeType: mime, dataBase64: stripped };
  }

  const apiKey = getApiKey();
  if (!apiKey) {
    return NextResponse.json({
      imageBase64: loadStubStickerBase64(),
      mimeType: "image/png",
      stub: true,
      message:
        "GEMINI_API_KEY が未設定のためプレースホルダ画像を返しています。`.env.local` にキーを設定すると AI 生成になります。",
    });
  }

  try {
    const { imageBase64, mimeType } = await generateStickerImageFromGemini({
      prompt,
      referenceImage,
    });
    return NextResponse.json({ imageBase64, mimeType, stub: false });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (msg === "INVALID_PROMPT") {
      return NextResponse.json({ error: "プロンプトが不正です。" }, { status: 400 });
    }
    return NextResponse.json({ error: msg }, { status: 502 });
  }
}

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

const DEFAULT_TRANSCRIBE_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-3.8-flash",
  "gemini-2.5-flash",
];

async function callGeminiTranscribe(
  model: string,
  geminiKey: string,
  cleanMime: string,
  base64Audio: string
): Promise<{ ok: true; text: string } | { ok: false; error: string }> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${geminiKey}`;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 30000);

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              {
                text: "Transcribe this voice recording accurately into plain text. Return ONLY the spoken words with natural punctuation and capitalization, and no extra commentary or labels. If no speech is audible, return an empty string.",
              },
              {
                inlineData: {
                  mimeType: cleanMime,
                  data: base64Audio,
                },
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0.1,
        },
      }),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);
    const data = await response.json();

    if (!response.ok) {
      return {
        ok: false,
        error: data?.error?.message || `Gemini API error (${response.status})`,
      };
    }

    const text =
      data?.candidates?.[0]?.content?.parts
        ?.map((p: any) => p.text || "")
        .join("")
        .trim() || "";

    return { ok: true, text };
  } catch (err: any) {
    clearTimeout(timeoutId);
    return {
      ok: false,
      error: err?.name === "AbortError" ? "Transcription timed out." : err?.message || "Failed to transcribe audio.",
    };
  }
}

async function discoverFlashModels(geminiKey: string): Promise<string[]> {
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${geminiKey}`);
    if (!res.ok) return [];
    const data = await res.json();
    const models: Array<{ name?: string; supportedGenerationMethods?: string[] }> = data?.models || [];
    return models
      .filter(
        (m) =>
          m.name &&
          m.supportedGenerationMethods?.includes("generateContent") &&
          m.name.includes("flash") &&
          !m.name.includes("2.0")
      )
      .map((m) => m.name!.replace(/^models\//, ""));
  } catch {
    return [];
  }
}

export async function POST(req: NextRequest) {
  try {
    const dbSettings = await db.appSetting.findMany();
    const settingsMap = new Map(dbSettings.map((s) => [s.key, s.value]));
    const geminiKey = settingsMap.get("GEMINI_API_KEY") || process.env.GEMINI_API_KEY;

    if (!geminiKey) {
      return NextResponse.json(
        { success: false, error: "Gemini API key is not configured. Add it in Settings." },
        { status: 400 }
      );
    }

    const formData = await req.formData();
    const audioFile = formData.get("audio");

    if (!audioFile || !(audioFile instanceof Blob)) {
      return NextResponse.json(
        { success: false, error: "No audio recording provided." },
        { status: 400 }
      );
    }

    if (audioFile.size === 0) {
      return NextResponse.json({ success: true, text: "" });
    }

    const arrayBuffer = await audioFile.arrayBuffer();
    const base64Audio = Buffer.from(arrayBuffer).toString("base64");
    const rawMime = audioFile.type || "audio/webm";
    const cleanMime = rawMime.split(";")[0].trim() || "audio/webm";

    const configuredModel = settingsMap.get("GEMINI_MODEL") || process.env.GEMINI_MODEL;
    const tried = new Set<string>();
    const initialModels = Array.from(
      new Set([...(configuredModel ? [configuredModel] : []), ...DEFAULT_TRANSCRIBE_MODELS])
    );

    let lastError = "Failed to transcribe audio.";

    for (const model of initialModels) {
      tried.add(model);
      const result = await callGeminiTranscribe(model, geminiKey, cleanMime, base64Audio);
      if (result.ok) {
        return NextResponse.json({ success: true, text: result.text });
      }
      lastError = result.error;
    }

    // Auto-discover active flash models if static defaults failed
    const discovered = await discoverFlashModels(geminiKey);
    for (const model of discovered) {
      if (tried.has(model)) continue;
      tried.add(model);
      const result = await callGeminiTranscribe(model, geminiKey, cleanMime, base64Audio);
      if (result.ok) {
        return NextResponse.json({ success: true, text: result.text });
      }
      lastError = result.error;
    }

    return NextResponse.json({ success: false, error: lastError }, { status: 502 });
  } catch (error: any) {
    console.error("POST /api/transcribe error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Transcription failed." },
      { status: 500 }
    );
  }
}

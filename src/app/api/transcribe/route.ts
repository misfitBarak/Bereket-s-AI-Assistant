import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

// Dedicated fast Gemini speech-to-text models (~1.5s latency)
const TRANSCRIBE_MODELS = ["gemini-transcribe-1", "gemini-3.5-transcribe"];

async function callGeminiTranscribe(
  model: string,
  geminiKey: string,
  cleanMime: string,
  base64Audio: string
): Promise<{ ok: true; text: string } | { ok: false; error: string }> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${geminiKey}`;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15000);

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              {
                text: "Transcribe this voice recording accurately into plain text. Return ONLY the spoken words with natural punctuation and capitalization, and no extra commentary or labels. If no speech is audible, return an empty string. Important proper-noun spelling: if you hear anything sounding like 'Abbay TV' (e.g. Albay TV, Abay TV, Abbey TV), write 'Abbay TV'; if you hear anything sounding like 'Judge Yitay' (e.g. Judgii Tay, Judge Yetay, Judge Itay, Judg Tay), write 'Judge Yitay'.",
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

    let lastError = "Failed to transcribe audio.";

    for (const model of TRANSCRIBE_MODELS) {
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

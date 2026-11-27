import { NextResponse } from "next/server";
import { hasServerSupabaseEnv } from "@/lib/supabase/server";

export async function GET() {
  const supabaseConfigured = hasServerSupabaseEnv();
  const geminiConfigured = Boolean(
    process.env.GEMINI_API_KEY &&
      process.env.GEMINI_API_KEY !== "your-gemini-api-key",
  );

  return NextResponse.json({
    status: "ok",
    app: "MEMORYA",
    supabaseConfigured,
    geminiConfigured,
    geminiModel: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
    geminiTtsModel: process.env.GEMINI_TTS_MODEL || "gemini-2.5-flash-preview-tts",
    ttsProviders: geminiConfigured
      ? ["gemini", "edge-neural", "dictionary", "browser-fallback"]
      : ["edge-neural", "dictionary", "browser-fallback"],
  });
}
